import 'package:cloud_firestore/cloud_firestore.dart';
import 'package:flutter/foundation.dart';

import '../models/choice.dart';
import '../models/game_options.dart';
import '../models/player_grant.dart';
import '../models/session.dart';
import '../models/status_effect.dart';
import '../models/world.dart';

/// Firestore-backed CRUD for the `sessions/{uid}` document.
class SessionService {
  final FirebaseFirestore _db = FirebaseFirestore.instance;

  DocumentReference<Map<String, dynamic>> _docRef(String uid) =>
      _db.collection('sessions').doc(uid);

  /// Creates a fresh session if the document does not yet exist.
  Future<void> ensureSessionExists(String uid) async {
    final ref = _docRef(uid);
    final snap = await ref.get();
    if (snap.exists) {
      debugPrint('[SessionService] Session exists for $uid');
      return;
    }
    final initial = Session.initial();
    debugPrint('[SessionService] Creating initial session for $uid');
    await ref.set(initial.toMap());
  }

  /// Overwrites the session document with a fresh start (used by New Game).
  Future<void> resetSession({
    required String uid,
    required GameOptions options,
  }) async {
    debugPrint(
      '[SessionService] Resetting session for $uid with options=${options.toMap()}',
    );
    final fresh = Session.initial(gameOptions: options);
    await _docRef(uid).set(fresh.toMap());
  }

  /// Overwrites the session document with a fresh start spawned from a World
  /// version. Stage 4 wire-now flow (the formal Save Slot system arrives in
  /// Stage 6). Difficulty falls back to the world's `difficultyOverride` if
  /// the caller didn't supply explicit options.
  ///
  /// Carries over the existing session's Gemini `model_id` so that picking
  /// a model in Settings is not silently reset every New Game.
  Future<void> resetSessionFromWorld({
    required String uid,
    required World world,
    required WorldVersion version,
    required GameOptions options,
  }) async {
    debugPrint(
      '[SessionService] Resetting session for $uid from world ${world.id}/${version.versionId}',
    );

    final existing = await _docRef(uid).get();
    SessionSettings carriedSettings = SessionSettings.initial();
    if (existing.exists) {
      final data = existing.data();
      final rawSettings = (data?['settings'] as Map?)?.cast<String, dynamic>();
      if (rawSettings != null) {
        carriedSettings = SessionSettings.fromMap(rawSettings);
      }
    }
    debugPrint(
      '[SessionService] Carrying over modelId=${carriedSettings.modelId} into new run',
    );

    final playerState = PlayerState(
      health: version.playerStartingHealth,
      inventory: List<String>.from(version.playerStartingInventory),
      location: version.playerStartingLocation,
      statusEffects: const <StatusEffect>[],
      traits: List<PlayerGrant>.from(version.playerGrants),
    );
    debugPrint(
      '[SessionService] resetSessionFromWorld traits=${playerState.traits.length} '
      '(copied from version.playerGrants)',
    );
    final openingScene = _openingSceneFromWorld(version);

    final session = Session(
      status: SessionStatus.idle,
      currentTurn: 0,
      playerState: playerState,
      currentScene: openingScene,
      history: const <HistoryEntry>[],
      settings: carriedSettings,
      gameOptions: options,
      worldRef: WorldRef(
        worldId: world.id,
        versionId: version.versionId,
        title: world.title,
        tone: version.tone.name,
        themes: version.themes,
        settingDigest: _buildSettingDigest(version),
      ),
    );
    await _docRef(uid).set(session.toMap());
  }

  /// Builds a synthetic opening scene from world content. No Gemini call is
  /// made — the first player action triggers a real Story Engine turn that
  /// already knows the world tone/themes via `worldRef`.
  ///
  /// When the world declares any [WorldVersion.playerGrants], an
  /// "already-granted" line is appended so turn 0 acknowledges the powers
  /// the protagonist starts with. The Story Engine then picks them up from
  /// `PlayerState.traits` on every subsequent turn.
  Scene _openingSceneFromWorld(WorldVersion version) {
    final buf = StringBuffer()
      ..writeln(version.worldOverview)
      ..writeln()
      ..write(version.playerStartingDescription);
    if (version.playerGrants.isNotEmpty) {
      final names = version.playerGrants
          .map((g) => g.name.trim().isEmpty ? '(unnamed)' : g.name.trim())
          .join('; ');
      buf
        ..writeln()
        ..writeln()
        ..write('You begin already attuned to: $names.');
      debugPrint(
        '[SessionService] _openingSceneFromWorld appended grants line '
        '(${version.playerGrants.length} grant(s))',
      );
    }
    return Scene(
      narrativeText: buf.toString(),
      imageUrl: null,
      choices: const <Choice>[
        Choice(
          text: 'Look around carefully.',
          archetype: ChoiceArchetype.cautious,
          dangerLevel: DangerLevel.normal,
        ),
        Choice(
          text: 'Move forward without hesitation.',
          archetype: ChoiceArchetype.aggressive,
          dangerLevel: DangerLevel.normal,
        ),
        Choice(
          text: 'Take stock of yourself and your surroundings.',
          archetype: ChoiceArchetype.strategic,
          dangerLevel: DangerLevel.normal,
        ),
      ],
      rejectionReason: null,
      lastDamageDelta: 0,
      lastWildcard: null,
    );
  }

  String _buildSettingDigest(WorldVersion version) {
    final digest = version.buildSettingDigest(maxLoreChars: 400);
    debugPrint(
      '[SessionService] settingDigest len=${digest.length} '
      'powers=${version.powerSystems.length} '
      'grants=${version.playerGrants.length}',
    );
    return digest;
  }

  /// Realtime stream of the session for the given user.
  Stream<Session?> watchSession(String uid) {
    return _docRef(uid).snapshots().map((snap) {
      if (!snap.exists) return null;
      final data = snap.data();
      if (data == null) return null;
      return Session.fromMap(data);
    });
  }

  /// Atomically writes a status change (used to lock UI while processing).
  Future<void> setStatus(String uid, SessionStatus status) async {
    debugPrint('[SessionService] Set status -> ${statusToString(status)} for $uid');
    await _docRef(uid).update({'status': statusToString(status)});
  }

  /// Updates the active Gemini model id stored under `settings.model_id`.
  Future<void> updateModel(String uid, String modelId) async {
    debugPrint('[SessionService] Update model -> $modelId for $uid');
    await _docRef(uid).update({'settings.model_id': modelId});
  }

  /// Updates the active difficulty (mid-game changeable).
  Future<void> updateDifficulty(String uid, Difficulty difficulty) async {
    debugPrint('[SessionService] Update difficulty -> ${difficulty.name} for $uid');
    await _docRef(uid).update({'gameOptions.difficulty': difficulty.name});
  }

  /// Applies a full turn result returned by the story engine.
  Future<void> applyTurnResult({
    required String uid,
    required String action,
    required String narrativeText,
    required PlayerState updatedState,
    required List<Choice> nextChoices,
    required int newTurn,
    required List<HistoryEntry> updatedHistory,
    required int damageDelta,
    WildcardEvent? wildcard,
    SessionStatus nextStatus = SessionStatus.idle,
  }) async {
    debugPrint(
      '[SessionService] Apply turn $newTurn for $uid (damage_delta=$damageDelta, wildcard=${wildcard?.label})',
    );
    await _docRef(uid).update({
      'status': statusToString(nextStatus),
      'current_turn': newTurn,
      'player_state': updatedState.toMap(),
      'current_scene': {
        'narrative_text': narrativeText,
        'image_url': null,
        'choices': nextChoices.map((c) => c.toMap()).toList(),
        'rejection_reason': null,
        'last_damage_delta': damageDelta,
        'last_wildcard': wildcard?.toMap(),
      },
      'history': updatedHistory.map((h) => h.toMap()).toList(),
    });
  }

  /// Restores a previous snapshot in-place (Rewind death model).
  Future<void> applyRewind({
    required String uid,
    required PlayerState revertedState,
    required int newTurn,
    required List<HistoryEntry> trimmedHistory,
    required String narrativeText,
    required List<Choice> nextChoices,
  }) async {
    debugPrint('[SessionService] Apply rewind for $uid -> turn $newTurn');
    await _docRef(uid).update({
      'status': statusToString(SessionStatus.idle),
      'current_turn': newTurn,
      'player_state': revertedState.toMap(),
      'current_scene': {
        'narrative_text': narrativeText,
        'image_url': null,
        'choices': nextChoices.map((c) => c.toMap()).toList(),
        'rejection_reason': null,
        'last_damage_delta': 0,
        'last_wildcard': null,
      },
      'history': trimmedHistory.map((h) => h.toMap()).toList(),
    });
  }
}
