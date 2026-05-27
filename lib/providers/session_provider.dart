import 'dart:async';
import 'dart:math';

import 'package:flutter/foundation.dart';

import '../models/choice.dart';
import '../models/game_options.dart';
import '../models/llm_backend_prefs.dart';
import '../models/session.dart';
import '../models/status_effect.dart';
import '../models/story_engine_result.dart';
import '../models/world.dart';
import '../services/gemini_service.dart';
import '../services/llm_prefs_store.dart';
import '../services/ollama_service.dart';
import '../services/session_migration_service.dart';
import '../services/session_service.dart';
import '../services/world_service.dart';

/// Provider exposing the live Firestore saves list + active save +
/// turn-processing actions. UI components read this and render purely from
/// [session] (active save) and [saves] (Continue list).
class SessionProvider extends ChangeNotifier {
  SessionProvider({
    required SessionService sessionService,
    required SessionMigrationService migrationService,
    required GeminiService geminiService,
    required OllamaService ollamaService,
    required WorldService worldService,
    required LlmPrefsStore llmPrefs,
  })  : _sessionService = sessionService,
        _migrationService = migrationService,
        _geminiService = geminiService,
        _ollamaService = ollamaService,
        _worldService = worldService,
        _llmPrefs = llmPrefs;

  final SessionService _sessionService;
  final SessionMigrationService _migrationService;
  final GeminiService _geminiService;
  final OllamaService _ollamaService;
  final WorldService _worldService;
  final LlmPrefsStore _llmPrefs;

  StreamSubscription<List<SaveSummary>>? _savesSub;
  StreamSubscription<Session?>? _activeSub;
  final Random _rng = Random();

  // ---------------------------------------------------------------------------
  // Public state
  // ---------------------------------------------------------------------------

  List<SaveSummary> _saves = const <SaveSummary>[];
  List<SaveSummary> get saves => _saves;

  Session? _session;
  Session? get session => _session;

  String? _activeSaveId;
  String? get activeSaveId => _activeSaveId;

  String? _uid;
  String? get uid => _uid;

  String? _lastError;
  String? get lastError => _lastError;

  /// Transient banner the UI can show (e.g., `Started: <world>`). Cleared
  /// once acknowledged by [clearTransientMessage].
  String? _transientMessage;
  String? get transientMessage => _transientMessage;

  /// When set, the GameScreen renders a one-shot rewind overlay with this
  /// in-world transition message. Cleared via [clearRewindTransition].
  String? _rewindTransition;
  String? get rewindTransition => _rewindTransition;

  bool _bootstrapped = false;
  bool get bootstrapped => _bootstrapped;

  /// Most-recently-played save summary, or null when the user has no saves.
  /// Drives the Resume bar on Home.
  SaveSummary? get mostRecentSave => _saves.isEmpty ? null : _saves.first;

  static const List<String> _rewindLines = [
    'The world folds back. You sense the moment unmake itself.',
    'Time peels backward. You stand again at the precipice.',
    'Reality flinches. The dust resettles. You have not yet chosen.',
    'A thread tightens. The wound never opens. You breathe again.',
    'The mirror cracks the other way. You are returned, unspent.',
    'The Dream blinks. What was about to be is undone.',
  ];

  void clearTransientMessage() {
    if (_transientMessage == null) return;
    _transientMessage = null;
    notifyListeners();
  }

  void clearRewindTransition() {
    if (_rewindTransition == null) return;
    _rewindTransition = null;
    notifyListeners();
  }

  // ---------------------------------------------------------------------------
  // Lifecycle
  // ---------------------------------------------------------------------------

  /// Called by the app's auth gate once the user is signed in and has a
  /// profile. Runs the one-shot legacy migration, then opens the saves
  /// stream. Idempotent for the same uid.
  Future<void> bootstrap(String uid) async {
    if (_uid == uid && _bootstrapped) {
      debugPrint('[SessionProvider] bootstrap skipped (already on $uid)');
      return;
    }
    debugPrint('[SessionProvider] Bootstrapping for uid=$uid');
    _uid = uid;

    // Stage 6 one-shot migration. Failures here are best-effort — log and
    // continue so a broken legacy doc doesn't lock the user out of new saves.
    try {
      final report = await _migrationService.migrateForUser(uid);
      debugPrint('[SessionProvider] migration report=$report');
    } catch (e, st) {
      debugPrint('[SessionProvider] migration ERROR: $e\n$st');
    }

    _savesSub?.cancel();
    _savesSub = _sessionService.watchSaves(uid).listen(
      (list) {
        debugPrint('[SessionProvider] saves stream count=${list.length}');
        _saves = list;
        notifyListeners();
      },
      onError: (Object e) {
        debugPrint('[SessionProvider] saves stream ERROR: $e');
        _lastError = e.toString();
        notifyListeners();
      },
    );
    _bootstrapped = true;
    notifyListeners();
  }

  /// Tears down state on sign-out. Cancels Firestore streams and clears
  /// in-memory data so the next user can bootstrap cleanly.
  void clear() {
    final hadWork = _savesSub != null ||
        _activeSub != null ||
        _uid != null ||
        _session != null ||
        _bootstrapped ||
        _transientMessage != null ||
        _rewindTransition != null ||
        _lastError != null ||
        _saves.isNotEmpty;
    if (!hadWork) {
      debugPrint('[SessionProvider] clear skipped (already clean)');
      return;
    }
    debugPrint('[SessionProvider] clear (uid was $_uid)');
    _savesSub?.cancel();
    _activeSub?.cancel();
    _savesSub = null;
    _activeSub = null;
    _session = null;
    _activeSaveId = null;
    _uid = null;
    _bootstrapped = false;
    _transientMessage = null;
    _rewindTransition = null;
    _lastError = null;
    _saves = const <SaveSummary>[];
    notifyListeners();
  }

  /// Subscribes to a specific save slot. Cancels any prior active sub.
  /// Returns a future that completes when the first snapshot lands.
  Future<void> openSave(String saveId) async {
    final uid = _uid;
    if (uid == null) {
      debugPrint('[SessionProvider] openSave ignored: no uid');
      return;
    }
    if (_activeSaveId == saveId && _activeSub != null) {
      debugPrint('[SessionProvider] openSave skipped (already on $saveId)');
      return;
    }
    debugPrint('[SessionProvider] openSave saveId=$saveId');
    _activeSub?.cancel();
    _activeSaveId = saveId;
    _session = null;
    notifyListeners();

    final completer = Completer<void>();
    _activeSub = _sessionService.watchSave(uid, saveId).listen(
      (s) {
        debugPrint(
          '[SessionProvider] active save update: turn=${s?.currentTurn} '
          'status=${s == null ? 'null' : statusToString(s.status)} '
          'hp=${s?.playerState.health}',
        );
        _session = s;
        notifyListeners();
        if (!completer.isCompleted) completer.complete();
      },
      onError: (Object e) {
        debugPrint('[SessionProvider] active save stream ERROR: $e');
        _lastError = e.toString();
        notifyListeners();
        if (!completer.isCompleted) completer.complete();
      },
    );

    // Bump lastPlayedAt so the Resume bar reflects the opening of an old
    // save even if the player doesn't take a turn this session.
    try {
      await _sessionService.touchLastPlayed(uid, saveId);
    } catch (e) {
      debugPrint('[SessionProvider] touchLastPlayed ERROR: $e');
    }

    return completer.future;
  }

  /// Stops watching the active save. Safe to call when nothing is open.
  void closeSave() {
    if (_activeSub == null && _activeSaveId == null && _session == null) {
      return;
    }
    debugPrint('[SessionProvider] closeSave (was $_activeSaveId)');
    _activeSub?.cancel();
    _activeSub = null;
    _activeSaveId = null;
    _session = null;
    notifyListeners();
  }

  // ---------------------------------------------------------------------------
  // Save-slot creation
  // ---------------------------------------------------------------------------

  /// Creates a brand-new save against [world] + [version], then opens it.
  /// Returns the freshly minted saveId on success, or null on failure.
  Future<String?> createSaveFromWorld({
    required World world,
    required WorldVersion version,
    required VersionMode versionMode,
    GameOptions? options,
    String? labelOverride,
  }) async {
    final uid = _uid;
    if (uid == null) return null;
    final effective = options ??
        (version.difficultyOverride == null
            ? GameOptions.defaults()
            : GameOptions.defaults()
                .copyWith(difficulty: version.difficultyOverride!));
    final label = labelOverride?.trim().isNotEmpty == true
        ? labelOverride!.trim()
        : _autoLabel(world.title);

    debugPrint(
      '[SessionProvider] createSaveFromWorld world=${world.id} '
      'version=${version.versionId} versionMode=${versionMode.name} '
      'options=${effective.toMap()} label="$label"',
    );

    try {
      final created = await _sessionService.createSaveFromWorld(
        uid: uid,
        world: world,
        version: version,
        options: effective,
        versionMode: versionMode,
        label: label,
      );
      _transientMessage = 'Started: ${world.title}';
      _lastError = null;
      notifyListeners();
      await openSave(created.saveId);
      return created.saveId;
    } catch (e, st) {
      debugPrint('[SessionProvider] createSaveFromWorld ERROR: $e\n$st');
      _lastError = e.toString();
      notifyListeners();
      return null;
    }
  }

  /// Legacy fallback for the rare GameOverOverlay path where a session died
  /// without ever having a [WorldRef]. Creates an empty save with no world.
  Future<String?> startNewLegacyGame(GameOptions options) async {
    final uid = _uid;
    if (uid == null) return null;
    debugPrint(
      '[SessionProvider] startNewLegacyGame options=${options.toMap()}',
    );
    try {
      final created = await _sessionService.createLegacySave(
        uid: uid,
        options: options,
        label: 'Untitled run',
      );
      _transientMessage = null;
      _lastError = null;
      notifyListeners();
      await openSave(created.saveId);
      return created.saveId;
    } catch (e) {
      debugPrint('[SessionProvider] startNewLegacyGame ERROR: $e');
      _lastError = e.toString();
      notifyListeners();
      return null;
    }
  }

  Future<void> renameSave(String saveId, String label) async {
    final uid = _uid;
    if (uid == null) return;
    try {
      await _sessionService.renameSave(uid, saveId, label);
    } catch (e) {
      debugPrint('[SessionProvider] renameSave ERROR: $e');
      _lastError = e.toString();
      notifyListeners();
    }
  }

  Future<void> deleteSave(String saveId) async {
    final uid = _uid;
    if (uid == null) return;
    debugPrint('[SessionProvider] deleteSave $saveId');
    try {
      if (_activeSaveId == saveId) closeSave();
      await _sessionService.deleteSave(uid, saveId);
    } catch (e) {
      debugPrint('[SessionProvider] deleteSave ERROR: $e');
      _lastError = e.toString();
      notifyListeners();
    }
  }

  // ---------------------------------------------------------------------------
  // Turn processing (operates on the currently-open save)
  // ---------------------------------------------------------------------------

  /// Player taps a pre-set choice. Locks UI, calls Gemini/Ollama, applies
  /// result (or routes into the configured death model when health hits 0).
  Future<void> submitPresetChoice(Choice choice) async {
    final uid = _uid;
    final saveId = _activeSaveId;
    final current = _session;
    if (uid == null || saveId == null || current == null) {
      debugPrint('[SessionProvider] submitPresetChoice ignored: not ready');
      return;
    }
    if (current.status == SessionStatus.processingAction ||
        current.status == SessionStatus.gameOver) {
      debugPrint(
        '[SessionProvider] submitPresetChoice ignored: '
        'status=${statusToString(current.status)}',
      );
      return;
    }

    debugPrint(
      '[SessionProvider] submitPresetChoice: "${choice.text}" '
      'archetype=${choice.archetype?.name ?? 'none'} '
      'danger=${choice.dangerLevel.name} saveId=$saveId',
    );
    _lastError = null;
    notifyListeners();

    try {
      await _sessionService.setStatus(uid, saveId, SessionStatus.processingAction);

      // Latest-mode saves try to catch up to the newest published world
      // version before consulting the Story Engine. Pinned saves skip this.
      Session effectiveCurrent = current;
      try {
        effectiveCurrent =
            await _maybeRefreshLatestWorldRef(uid: uid, saveId: saveId, current: current) ??
                current;
      } catch (e) {
        debugPrint('[SessionProvider] latest-mode refresh failed: $e');
      }

      final history = effectiveCurrent.history.map((h) {
        final m = h.toMap();
        final rawAction = m['action'];
        if (rawAction is String) {
          final cleaned = stripArchetypeLabel(rawAction);
          if (cleaned != rawAction) {
            debugPrint(
              '[SessionProvider] stripped archetype label from history '
              'action turn=${m['turn']}: "$rawAction" -> "$cleaned"',
            );
          }
          m['action'] = cleaned;
        }
        return m;
      }).toList(growable: false);
      final recent = history.length <= 5
          ? history
          : history.sublist(history.length - 5);

      final worldTone = effectiveCurrent.worldRef?.tone.isNotEmpty == true
          ? <String>[effectiveCurrent.worldRef!.tone]
          : const <String>[];
      final worldThemes =
          effectiveCurrent.worldRef?.themes ?? const <String>[];
      final worldSettingDigest =
          effectiveCurrent.worldRef?.settingDigest ?? '';
      debugPrint(
        '[SessionProvider] world context tone=${worldTone.join(",")} '
        'themes=${worldThemes.length} '
        'digestLen=${worldSettingDigest.length} '
        'versionId=${effectiveCurrent.worldRef?.versionId ?? "n/a"} '
        'mode=${effectiveCurrent.versionMode.name}',
      );

      final result = await _generateNextTurn(
        current: effectiveCurrent,
        action: choice.text,
        actionArchetype: choice.archetype?.name,
        actionDangerLevel: choice.dangerLevel.name,
        actionIsCatastrophic: choice.isCatastrophic,
        recentHistory: recent,
        worldTone: worldTone,
        worldThemes: worldThemes,
        worldSettingDigest: worldSettingDigest,
      );

      final preActionSnapshot =
          PlayerStateSnapshot.from(effectiveCurrent.playerState);
      final isDeath = result.health <= 0;
      debugPrint(
        '[SessionProvider] Story result: new_hp=${result.health} '
        'damage_delta=${result.damageDelta} death=$isDeath',
      );

      if (isDeath) {
        await _handleDeath(
          uid: uid,
          saveId: saveId,
          current: effectiveCurrent,
          choice: choice,
          preActionSnapshot: preActionSnapshot,
          result: result,
        );
      } else {
        await _applyNormalTurn(
          uid: uid,
          saveId: saveId,
          current: effectiveCurrent,
          choice: choice,
          preActionSnapshot: preActionSnapshot,
          result: result,
        );
      }
    } catch (e, st) {
      debugPrint('[SessionProvider] submitPresetChoice ERROR: $e\n$st');
      _lastError = e.toString();
      try {
        await _sessionService.setStatus(uid, saveId, SessionStatus.idle);
      } catch (_) {}
      notifyListeners();
    }
  }

  Future<void> _applyNormalTurn({
    required String uid,
    required String saveId,
    required Session current,
    required Choice choice,
    required PlayerStateSnapshot preActionSnapshot,
    required StoryTurnResult result,
  }) async {
    final newTurn = current.currentTurn + 1;
    final newEntry = HistoryEntry(
      turn: newTurn,
      action: choice.text,
      archetype: choice.archetype,
      result: result.narrativeText,
      snapshot: preActionSnapshot,
    );
    final updatedHistory = [...current.history, newEntry];

    final updatedState = current.playerState.copyWith(
      health: result.health,
      inventory: result.inventory,
      location: result.location,
      statusEffects: result.statusEffects,
    );

    await _sessionService.applyTurnResult(
      uid: uid,
      saveId: saveId,
      action: choice.text,
      narrativeText: result.narrativeText,
      updatedState: updatedState,
      nextChoices: result.nextChoices,
      newTurn: newTurn,
      updatedHistory: updatedHistory,
      damageDelta: result.damageDelta,
      wildcard: result.wildcardEvent,
      powerManifest: result.powerManifest,
    );
    debugPrint(
      '[SessionProvider] Turn $newTurn applied successfully saveId=$saveId '
      'powerManifest=${result.powerManifest.length}',
    );
  }

  Future<void> _handleDeath({
    required String uid,
    required String saveId,
    required Session current,
    required Choice choice,
    required PlayerStateSnapshot preActionSnapshot,
    required StoryTurnResult result,
  }) async {
    switch (current.gameOptions.deathModel) {
      case DeathModel.permadeath:
        await _applyDeathPermadeath(
          uid: uid,
          saveId: saveId,
          current: current,
          choice: choice,
          preActionSnapshot: preActionSnapshot,
          result: result,
        );
        break;
      case DeathModel.rewind:
        await _applyDeathRewind(
          uid: uid,
          saveId: saveId,
          narrativeText: result.narrativeText,
        );
        break;
      case DeathModel.resurrection:
        await _applyDeathResurrection(
          uid: uid,
          saveId: saveId,
          current: current,
          choice: choice,
          preActionSnapshot: preActionSnapshot,
          result: result,
        );
        break;
    }
  }

  Future<void> _applyDeathPermadeath({
    required String uid,
    required String saveId,
    required Session current,
    required Choice choice,
    required PlayerStateSnapshot preActionSnapshot,
    required StoryTurnResult result,
  }) async {
    debugPrint('[SessionProvider] Death: permadeath saveId=$saveId');
    final newTurn = current.currentTurn + 1;
    final newEntry = HistoryEntry(
      turn: newTurn,
      action: choice.text,
      archetype: choice.archetype,
      result: result.narrativeText,
      snapshot: preActionSnapshot,
    );
    final updatedHistory = [...current.history, newEntry];
    final updatedState = current.playerState.copyWith(
      health: 0,
      inventory: result.inventory,
      location: result.location,
      statusEffects: result.statusEffects,
    );
    await _sessionService.applyTurnResult(
      uid: uid,
      saveId: saveId,
      action: choice.text,
      narrativeText: result.narrativeText,
      updatedState: updatedState,
      nextChoices: result.nextChoices,
      newTurn: newTurn,
      updatedHistory: updatedHistory,
      damageDelta: result.damageDelta,
      wildcard: result.wildcardEvent,
      powerManifest: result.powerManifest,
      nextStatus: SessionStatus.gameOver,
    );
  }

  Future<void> _applyDeathRewind({
    required String uid,
    required String saveId,
    required String narrativeText,
  }) async {
    debugPrint('[SessionProvider] Death: rewind (turn not applied)');
    final line = _rewindLines[_rng.nextInt(_rewindLines.length)];
    _rewindTransition =
        '$line\n\nYou died: "${_truncate(narrativeText, 120)}"';
    await _sessionService.setStatus(uid, saveId, SessionStatus.idle);
    notifyListeners();
  }

  Future<void> _applyDeathResurrection({
    required String uid,
    required String saveId,
    required Session current,
    required Choice choice,
    required PlayerStateSnapshot preActionSnapshot,
    required StoryTurnResult result,
  }) async {
    debugPrint('[SessionProvider] Death: resurrection saveId=$saveId');

    final droppedInventory = _halveInventory(result.inventory);
    final penalizedState = current.playerState.copyWith(
      health: 50,
      inventory: droppedInventory,
      location: result.location,
      statusEffects: [
        const StatusEffect(
          type: 'scarred',
          severity: EffectSeverity.moderate,
          turnsRemaining: 5,
        ),
      ],
    );

    final resurrection = await _generateResurrection(
      lastSceneSummary: {
        'final_narrative': result.narrativeText,
        'location': result.location,
      },
      postPenaltyPlayerState: penalizedState.toMap(),
    );

    final deathTurn = current.currentTurn + 1;
    final resurrectionTurn = deathTurn + 1;

    final updatedHistory = [
      ...current.history,
      HistoryEntry(
        turn: deathTurn,
        action: choice.text,
        archetype: choice.archetype,
        result: result.narrativeText,
        snapshot: preActionSnapshot,
      ),
      HistoryEntry(
        turn: resurrectionTurn,
        action: '(resurrection)',
        result: resurrection.narrativeText,
        snapshot: PlayerStateSnapshot.from(penalizedState),
      ),
    ];

    await _sessionService.applyTurnResult(
      uid: uid,
      saveId: saveId,
      action: '(resurrection)',
      narrativeText: resurrection.narrativeText,
      updatedState: penalizedState,
      nextChoices: resurrection.nextChoices,
      newTurn: resurrectionTurn,
      updatedHistory: updatedHistory,
      damageDelta: 0,
      wildcard: null,
    );
  }

  /// For latest-mode saves: peek at the world's current version. If the save
  /// is on a stale version, fetch the new one, rewrite the [WorldRef] in
  /// Firestore, and return an updated [Session] for the rest of this turn to
  /// use. Returns null when nothing changed (pinned, no worldId, or already
  /// up-to-date).
  Future<Session?> _maybeRefreshLatestWorldRef({
    required String uid,
    required String saveId,
    required Session current,
  }) async {
    if (current.versionMode != VersionMode.latest) return null;
    final worldId = current.worldId;
    if (worldId.isEmpty) return null;
    final ref = current.worldRef;
    if (ref == null) return null;

    final world = await _worldService.getWorld(worldId);
    if (world == null) {
      debugPrint(
        '[SessionProvider] latest refresh: world $worldId missing; '
        'leaving worldRef as-is.',
      );
      return null;
    }
    final newestVid = world.currentVersionId;
    if (newestVid == null || newestVid == ref.versionId) {
      return null;
    }
    final newVersion = await _worldService.getVersion(worldId, newestVid);
    if (newVersion == null) {
      debugPrint(
        '[SessionProvider] latest refresh: target version '
        '$worldId/$newestVid missing; leaving worldRef as-is.',
      );
      return null;
    }
    final newRef = _sessionService.buildWorldRef(world, newVersion);
    await _sessionService.updateWorldRef(
      uid: uid,
      saveId: saveId,
      newRef: newRef,
    );
    debugPrint(
      '[SessionProvider] latest refresh: '
      '${ref.versionId} -> ${newRef.versionId} (worldId=$worldId)',
    );
    return Session(
      saveId: current.saveId,
      label: current.label,
      worldId: current.worldId,
      versionMode: current.versionMode,
      pinnedVersionId: current.pinnedVersionId,
      status: current.status,
      currentTurn: current.currentTurn,
      playerState: current.playerState,
      currentScene: current.currentScene,
      history: current.history,
      gameOptions: current.gameOptions,
      worldRef: newRef,
      createdAt: current.createdAt,
      updatedAt: current.updatedAt,
      lastPlayedAt: current.lastPlayedAt,
    );
  }

  /// Randomly drops half of the given inventory list (rounded down).
  List<String> _halveInventory(List<String> inv) {
    if (inv.length <= 1) return List<String>.from(inv);
    final keepCount = inv.length - (inv.length ~/ 2);
    final shuffled = List<String>.from(inv)..shuffle(_rng);
    return shuffled.take(keepCount).toList();
  }

  String _truncate(String s, int max) =>
      s.length <= max ? s : '${s.substring(0, max)}...';

  Future<StoryTurnResult> _generateNextTurn({
    required Session current,
    required String action,
    String? actionArchetype,
    String? actionDangerLevel,
    bool actionIsCatastrophic = false,
    required List<Map<String, dynamic>> recentHistory,
    required List<String> worldTone,
    required List<String> worldThemes,
    required String worldSettingDigest,
  }) async {
    if (_llmPrefs.provider == StoryLlmProvider.ollama) {
      final model = _llmPrefs.ollamaModel.trim();
      if (model.isEmpty) {
        throw const FormatException(
          'Ollama model is not set. Pick or enter a model in Settings.',
        );
      }
      debugPrint(
        '[SessionProvider] story backend=ollama model=$model base=${_llmPrefs.ollamaBaseUrl} '
        'action_danger=${actionDangerLevel ?? 'n/a'} catastrophic=$actionIsCatastrophic',
      );
      return _ollamaService.generateNextTurn(
        baseUrl: _llmPrefs.ollamaBaseUrl,
        model: model,
        action: action,
        actionArchetype: actionArchetype,
        actionDangerLevel: actionDangerLevel,
        actionIsCatastrophic: actionIsCatastrophic,
        difficulty: current.gameOptions.difficulty.name,
        playerState: current.playerState.toMap(),
        recentHistory: recentHistory,
        worldTone: worldTone,
        worldThemes: worldThemes,
        worldSettingDigest: worldSettingDigest,
      );
    }
    final geminiModelId = _llmPrefs.geminiModelId;
    debugPrint(
      '[SessionProvider] story backend=gemini model=$geminiModelId '
      'action_danger=${actionDangerLevel ?? 'n/a'} catastrophic=$actionIsCatastrophic',
    );
    return _geminiService.generateNextTurn(
      modelId: geminiModelId,
      action: action,
      actionArchetype: actionArchetype,
      actionDangerLevel: actionDangerLevel,
      actionIsCatastrophic: actionIsCatastrophic,
      difficulty: current.gameOptions.difficulty.name,
      playerState: current.playerState.toMap(),
      recentHistory: recentHistory,
      worldTone: worldTone,
      worldThemes: worldThemes,
      worldSettingDigest: worldSettingDigest,
    );
  }

  Future<ResurrectionResult> _generateResurrection({
    required Map<String, dynamic> lastSceneSummary,
    required Map<String, dynamic> postPenaltyPlayerState,
  }) async {
    if (_llmPrefs.provider == StoryLlmProvider.ollama) {
      final model = _llmPrefs.ollamaModel.trim();
      if (model.isEmpty) {
        throw const FormatException(
          'Ollama model is not set. Pick or enter a model in Settings.',
        );
      }
      debugPrint(
        '[SessionProvider] resurrection backend=ollama model=$model base=${_llmPrefs.ollamaBaseUrl}',
      );
      return _ollamaService.generateResurrection(
        baseUrl: _llmPrefs.ollamaBaseUrl,
        model: model,
        lastSceneSummary: lastSceneSummary,
        postPenaltyPlayerState: postPenaltyPlayerState,
      );
    }
    final geminiModelId = _llmPrefs.geminiModelId;
    debugPrint(
      '[SessionProvider] resurrection backend=gemini model=$geminiModelId',
    );
    return _geminiService.generateResurrection(
      modelId: geminiModelId,
      lastSceneSummary: lastSceneSummary,
      postPenaltyPlayerState: postPenaltyPlayerState,
    );
  }

  /// Mid-game difficulty change on the open save.
  Future<void> updateDifficulty(Difficulty difficulty) async {
    final uid = _uid;
    final saveId = _activeSaveId;
    if (uid == null || saveId == null) return;
    debugPrint(
      '[SessionProvider] updateDifficulty -> ${difficulty.name} saveId=$saveId',
    );
    try {
      await _sessionService.updateDifficulty(uid, saveId, difficulty);
    } catch (e) {
      debugPrint('[SessionProvider] updateDifficulty ERROR: $e');
      _lastError = e.toString();
      notifyListeners();
    }
  }

  String _autoLabel(String worldTitle) {
    String pad(int v) => v.toString().padLeft(2, '0');
    final now = DateTime.now();
    final stamp =
        '${now.year}-${pad(now.month)}-${pad(now.day)} ${pad(now.hour)}:${pad(now.minute)}';
    final title = worldTitle.trim().isEmpty ? 'Run' : worldTitle.trim();
    return '$title \u00b7 $stamp';
  }

  @override
  void dispose() {
    _savesSub?.cancel();
    _activeSub?.cancel();
    super.dispose();
  }
}
