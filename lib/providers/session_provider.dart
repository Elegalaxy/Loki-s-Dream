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
import '../services/session_service.dart';

/// Provider exposing the live Firestore session + turn-processing actions.
/// UI components read this and render purely from [session].
class SessionProvider extends ChangeNotifier {
  SessionProvider({
    required SessionService sessionService,
    required GeminiService geminiService,
    required OllamaService ollamaService,
    required LlmPrefsStore llmPrefs,
  })  : _sessionService = sessionService,
        _geminiService = geminiService,
        _ollamaService = ollamaService,
        _llmPrefs = llmPrefs;

  final SessionService _sessionService;
  final GeminiService _geminiService;
  final OllamaService _ollamaService;
  final LlmPrefsStore _llmPrefs;

  StreamSubscription<Session?>? _sub;
  final Random _rng = Random();

  Session? _session;
  Session? get session => _session;

  String? _uid;
  String? get uid => _uid;

  String? _lastError;
  String? get lastError => _lastError;

  /// Transient banner the UI can show (e.g., "You died. Rewinding..."). Cleared
  /// once acknowledged by [clearTransientMessage].
  String? _transientMessage;
  String? get transientMessage => _transientMessage;

  /// When set, the GameScreen renders a one-shot rewind overlay with this
  /// in-world transition message. Cleared via [clearRewindTransition].
  String? _rewindTransition;
  String? get rewindTransition => _rewindTransition;

  static const List<String> _rewindLines = [
    'The world folds back. You sense the moment unmake itself.',
    'Time peels backward. You stand again at the precipice.',
    'Reality flinches. The dust resettles. You have not yet chosen.',
    'A thread tightens. The wound never opens. You breathe again.',
    'The mirror cracks the other way. You are returned, unspent.',
    'The Dream blinks. What was about to be is undone.',
  ];

  bool _bootstrapped = false;
  bool get bootstrapped => _bootstrapped;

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

  /// Called by the app's auth gate once the user is signed in and has a
  /// profile. Idempotent for the same uid.
  Future<void> bootstrap(String uid) async {
    if (_uid == uid && _bootstrapped) {
      debugPrint('[SessionProvider] bootstrap skipped (already on $uid)');
      return;
    }
    debugPrint('[SessionProvider] Bootstrapping for uid=$uid');
    _uid = uid;
    await _sessionService.ensureSessionExists(uid);
    _sub?.cancel();
    _sub = _sessionService.watchSession(uid).listen(
      (s) {
        debugPrint(
          '[SessionProvider] Session update: turn=${s?.currentTurn} status=${s == null ? 'null' : statusToString(s.status)} hp=${s?.playerState.health}',
        );
        _session = s;
        notifyListeners();
      },
      onError: (Object e) {
        debugPrint('[SessionProvider] Stream error: $e');
        _lastError = e.toString();
        notifyListeners();
      },
    );
    _bootstrapped = true;
    notifyListeners();
  }

  /// Tears down state on sign-out. Cancels the Firestore stream and clears
  /// in-memory data so the next user can bootstrap cleanly.
  void clear() {
    final hadWork = _sub != null ||
        _uid != null ||
        _session != null ||
        _bootstrapped ||
        _transientMessage != null ||
        _rewindTransition != null ||
        _lastError != null;
    if (!hadWork) {
      debugPrint('[SessionProvider] clear skipped (already clean)');
      return;
    }
    debugPrint('[SessionProvider] clear (uid was $_uid)');
    _sub?.cancel();
    _sub = null;
    _session = null;
    _uid = null;
    _bootstrapped = false;
    _transientMessage = null;
    _rewindTransition = null;
    _lastError = null;
    notifyListeners();
  }

  /// Player taps a pre-set choice. Locks UI, calls Gemini, applies result
  /// (or routes into the configured death model when health hits 0).
  Future<void> submitPresetChoice(Choice choice) async {
    final uid = _uid;
    final current = _session;
    if (uid == null || current == null) {
      debugPrint('[SessionProvider] submitPresetChoice ignored: not ready');
      return;
    }
    if (current.status == SessionStatus.processingAction ||
        current.status == SessionStatus.gameOver) {
      debugPrint(
        '[SessionProvider] submitPresetChoice ignored: status=${statusToString(current.status)}',
      );
      return;
    }

    debugPrint(
      '[SessionProvider] submitPresetChoice: "${choice.text}" archetype=${choice.archetype?.name ?? 'none'} danger=${choice.dangerLevel.name}',
    );
    _lastError = null;
    notifyListeners();

    try {
      await _sessionService.setStatus(uid, SessionStatus.processingAction);

      final history = current.history
          .map((h) => h.toMap())
          .toList(growable: false);
      final recent = history.length <= 5
          ? history
          : history.sublist(history.length - 5);

      final worldTone = current.worldRef?.tone.isNotEmpty == true
          ? <String>[current.worldRef!.tone]
          : const <String>[];
      final worldThemes = current.worldRef?.themes ?? const <String>[];
      final worldSettingDigest = current.worldRef?.settingDigest ?? '';
      debugPrint(
        '[SessionProvider] world context tone=${worldTone.join(",")} '
        'themes=${worldThemes.length} digestLen=${worldSettingDigest.length}',
      );

      final result = await _generateNextTurn(
        current: current,
        action: choice.text,
        actionArchetype: choice.archetype?.name,
        actionDangerLevel: choice.dangerLevel.name,
        actionIsCatastrophic: choice.isCatastrophic,
        recentHistory: recent,
        worldTone: worldTone,
        worldThemes: worldThemes,
        worldSettingDigest: worldSettingDigest,
      );

      final preActionSnapshot = PlayerStateSnapshot.from(current.playerState);
      final isDeath = result.health <= 0;
      debugPrint(
        '[SessionProvider] Story result: new_hp=${result.health} damage_delta=${result.damageDelta} death=$isDeath',
      );

      if (isDeath) {
        await _handleDeath(
          uid: uid,
          current: current,
          choice: choice,
          preActionSnapshot: preActionSnapshot,
          result: result,
        );
      } else {
        await _applyNormalTurn(
          uid: uid,
          current: current,
          choice: choice,
          preActionSnapshot: preActionSnapshot,
          result: result,
        );
      }
    } catch (e, st) {
      debugPrint('[SessionProvider] submitPresetChoice ERROR: $e\n$st');
      _lastError = e.toString();
      try {
        await _sessionService.setStatus(uid, SessionStatus.idle);
      } catch (_) {}
      notifyListeners();
    }
  }

  Future<void> _applyNormalTurn({
    required String uid,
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
      action: choice.text,
      narrativeText: result.narrativeText,
      updatedState: updatedState,
      nextChoices: result.nextChoices,
      newTurn: newTurn,
      updatedHistory: updatedHistory,
      damageDelta: result.damageDelta,
      wildcard: result.wildcardEvent,
    );
    debugPrint('[SessionProvider] Turn $newTurn applied successfully');
  }

  Future<void> _handleDeath({
    required String uid,
    required Session current,
    required Choice choice,
    required PlayerStateSnapshot preActionSnapshot,
    required StoryTurnResult result,
  }) async {
    switch (current.gameOptions.deathModel) {
      case DeathModel.permadeath:
        await _applyDeathPermadeath(
          uid: uid,
          current: current,
          choice: choice,
          preActionSnapshot: preActionSnapshot,
          result: result,
        );
        break;
      case DeathModel.rewind:
        await _applyDeathRewind(uid: uid, narrativeText: result.narrativeText);
        break;
      case DeathModel.resurrection:
        await _applyDeathResurrection(
          uid: uid,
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
    required Session current,
    required Choice choice,
    required PlayerStateSnapshot preActionSnapshot,
    required StoryTurnResult result,
  }) async {
    debugPrint('[SessionProvider] Death: permadeath');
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
      action: choice.text,
      narrativeText: result.narrativeText,
      updatedState: updatedState,
      nextChoices: result.nextChoices,
      newTurn: newTurn,
      updatedHistory: updatedHistory,
      damageDelta: result.damageDelta,
      wildcard: result.wildcardEvent,
      nextStatus: SessionStatus.gameOver,
    );
  }

  Future<void> _applyDeathRewind({
    required String uid,
    required String narrativeText,
  }) async {
    debugPrint('[SessionProvider] Death: rewind (turn not applied)');
    final line = _rewindLines[_rng.nextInt(_rewindLines.length)];
    _rewindTransition =
        '$line\n\nYou died: "${_truncate(narrativeText, 120)}"';
    await _sessionService.setStatus(uid, SessionStatus.idle);
    notifyListeners();
  }

  Future<void> _applyDeathResurrection({
    required String uid,
    required Session current,
    required Choice choice,
    required PlayerStateSnapshot preActionSnapshot,
    required StoryTurnResult result,
  }) async {
    debugPrint('[SessionProvider] Death: resurrection');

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
      current: current,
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
    debugPrint(
      '[SessionProvider] story backend=gemini model=${current.settings.modelId} '
      'action_danger=${actionDangerLevel ?? 'n/a'} catastrophic=$actionIsCatastrophic',
    );
    return _geminiService.generateNextTurn(
      modelId: current.settings.modelId,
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
    required Session current,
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
    debugPrint(
      '[SessionProvider] resurrection backend=gemini model=${current.settings.modelId}',
    );
    return _geminiService.generateResurrection(
      modelId: current.settings.modelId,
      lastSceneSummary: lastSceneSummary,
      postPenaltyPlayerState: postPenaltyPlayerState,
    );
  }

  /// Updates the active Gemini model in Firestore. UI reflects via stream.
  Future<void> updateModel(String modelId) async {
    final uid = _uid;
    if (uid == null) return;
    debugPrint('[SessionProvider] updateModel -> $modelId');
    try {
      await _sessionService.updateModel(uid, modelId);
    } catch (e) {
      debugPrint('[SessionProvider] updateModel ERROR: $e');
      _lastError = e.toString();
      notifyListeners();
    }
  }

  /// Mid-game difficulty change.
  Future<void> updateDifficulty(Difficulty difficulty) async {
    final uid = _uid;
    if (uid == null) return;
    debugPrint('[SessionProvider] updateDifficulty -> ${difficulty.name}');
    try {
      await _sessionService.updateDifficulty(uid, difficulty);
    } catch (e) {
      debugPrint('[SessionProvider] updateDifficulty ERROR: $e');
      _lastError = e.toString();
      notifyListeners();
    }
  }

  /// Starts a fresh game with the provided options. Overwrites the existing
  /// session document.
  Future<void> startNewGame(GameOptions options) async {
    final uid = _uid;
    if (uid == null) return;
    debugPrint('[SessionProvider] startNewGame options=${options.toMap()}');
    try {
      await _sessionService.resetSession(uid: uid, options: options);
      _transientMessage = null;
      _lastError = null;
      notifyListeners();
    } catch (e) {
      debugPrint('[SessionProvider] startNewGame ERROR: $e');
      _lastError = e.toString();
      notifyListeners();
    }
  }

  /// Starts a fresh game from a world version (Stage 4 wire-now flow — Stage 6
  /// will move this into the save-slot subcollection). Overwrites the current
  /// single-session doc.
  ///
  /// If [options] is null, falls back to defaults but uses the world's
  /// `difficultyOverride` when present.
  Future<void> startNewGameFromWorld({
    required World world,
    required WorldVersion version,
    GameOptions? options,
  }) async {
    final uid = _uid;
    if (uid == null) return;
    final effective = options ??
        (version.difficultyOverride == null
            ? GameOptions.defaults()
            : GameOptions.defaults()
                .copyWith(difficulty: version.difficultyOverride!));
    debugPrint(
      '[SessionProvider] startNewGameFromWorld world=${world.id} version=${version.versionId} options=${effective.toMap()}',
    );
    try {
      await _sessionService.resetSessionFromWorld(
        uid: uid,
        world: world,
        version: version,
        options: effective,
      );
      _transientMessage = 'Started: ${world.title}';
      _lastError = null;
      notifyListeners();
    } catch (e) {
      debugPrint('[SessionProvider] startNewGameFromWorld ERROR: $e');
      _lastError = e.toString();
      notifyListeners();
    }
  }

  @override
  void dispose() {
    _sub?.cancel();
    super.dispose();
  }
}
