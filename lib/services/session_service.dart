import 'package:cloud_firestore/cloud_firestore.dart';
import 'package:flutter/foundation.dart';

import '../models/choice.dart';
import '../models/game_options.dart';
import '../models/player_grant.dart';
import '../models/power_manifest_entry.dart';
import '../models/session.dart';
import '../models/status_effect.dart';
import '../models/world.dart';

/// Firestore-backed CRUD for save slots at `sessions/{uid}/saves/{saveId}`.
/// (Stage 6 — replaces the pre-Stage-6 single `sessions/{uid}` doc; legacy
/// docs are migrated forward by [SessionMigrationService].)
class SessionService {
  SessionService({FirebaseFirestore? firestore})
      : _db = firestore ?? FirebaseFirestore.instance;

  final FirebaseFirestore _db;

  CollectionReference<Map<String, dynamic>> _saves(String uid) =>
      _db.collection('sessions').doc(uid).collection('saves');

  DocumentReference<Map<String, dynamic>> _saveRef(String uid, String saveId) =>
      _saves(uid).doc(saveId);

  // ---------------------------------------------------------------------------
  // Reads
  // ---------------------------------------------------------------------------

  /// Realtime stream of the user's save slots, newest-played first.
  Stream<List<SaveSummary>> watchSaves(String uid) {
    return _saves(uid).snapshots().map((qs) {
      final list = qs.docs
          .map((d) => SaveSummary.fromMap(d.id, d.data()))
          .toList();
      // Sort client-side so we don't need a composite index in MVP. Pulls
      // most-recently-played to the top; ties broken by createdAt desc.
      list.sort((a, b) {
        final lp = (b.lastPlayedAt ?? b.createdAt ?? DateTime(0))
            .compareTo(a.lastPlayedAt ?? a.createdAt ?? DateTime(0));
        return lp;
      });
      return list;
    });
  }

  Stream<Session?> watchSave(String uid, String saveId) {
    return _saveRef(uid, saveId).snapshots().map((snap) {
      if (!snap.exists) return null;
      final data = snap.data();
      if (data == null) return null;
      return Session.fromMap(data);
    });
  }

  Future<Session?> getSave(String uid, String saveId) async {
    final snap = await _saveRef(uid, saveId).get();
    if (!snap.exists) return null;
    final data = snap.data();
    if (data == null) return null;
    return Session.fromMap(data);
  }

  // ---------------------------------------------------------------------------
  // Save-slot creation
  // ---------------------------------------------------------------------------

  /// Creates a brand-new save slot from a [World] + [WorldVersion]. Returns
  /// the freshly minted [Session] (with auto-generated saveId). The Gemini
  /// model is per-account (see `LlmPrefsStore` + `users/{uid}.defaultGeminiModelId`),
  /// so this method takes no model parameter.
  Future<Session> createSaveFromWorld({
    required String uid,
    required World world,
    required WorldVersion version,
    required GameOptions options,
    required VersionMode versionMode,
    required String label,
  }) async {
    final ref = _saves(uid).doc();
    final saveId = ref.id;
    debugPrint(
      '[SessionService] createSaveFromWorld uid=$uid saveId=$saveId '
      'world=${world.id}/${version.versionId} versionMode=${versionMode.name} '
      'options=${options.toMap()} label="$label"',
    );

    final playerState = PlayerState(
      health: version.playerStartingHealth,
      inventory: List<String>.from(version.playerStartingInventory),
      location: version.playerStartingLocation,
      statusEffects: const <StatusEffect>[],
      traits: List<PlayerGrant>.from(version.playerGrants),
    );
    final openingScene = _openingSceneFromWorld(version);
    final session = Session(
      saveId: saveId,
      label: label,
      worldId: world.id,
      versionMode: versionMode,
      pinnedVersionId:
          versionMode == VersionMode.pinned ? version.versionId : null,
      status: SessionStatus.idle,
      currentTurn: 0,
      playerState: playerState,
      currentScene: openingScene,
      history: const <HistoryEntry>[],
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

    final payload = <String, dynamic>{
      ...session.toMap(),
      'createdAt': FieldValue.serverTimestamp(),
      'updatedAt': FieldValue.serverTimestamp(),
      'lastPlayedAt': FieldValue.serverTimestamp(),
    };
    await ref.set(payload);
    debugPrint(
      '[SessionService] createSaveFromWorld done saveId=$saveId '
      'traits=${playerState.traits.length}',
    );
    return session;
  }

  /// Creates a save slot with **no** world (legacy fallback used when a death
  /// path triggers Start-New-Game on a session that never had a worldRef).
  /// Real saves go through [createSaveFromWorld].
  Future<Session> createLegacySave({
    required String uid,
    required GameOptions options,
    required String label,
  }) async {
    final ref = _saves(uid).doc();
    final saveId = ref.id;
    debugPrint(
      '[SessionService] createLegacySave uid=$uid saveId=$saveId '
      'options=${options.toMap()} label="$label"',
    );
    final base = Session.initial(gameOptions: options);
    final session = Session(
      saveId: saveId,
      label: label,
      worldId: '',
      versionMode: VersionMode.latest,
      pinnedVersionId: null,
      status: base.status,
      currentTurn: base.currentTurn,
      playerState: base.playerState,
      currentScene: base.currentScene,
      history: base.history,
      gameOptions: base.gameOptions,
      worldRef: null,
    );
    final payload = <String, dynamic>{
      ...session.toMap(),
      'createdAt': FieldValue.serverTimestamp(),
      'updatedAt': FieldValue.serverTimestamp(),
      'lastPlayedAt': FieldValue.serverTimestamp(),
    };
    await ref.set(payload);
    return session;
  }

  // ---------------------------------------------------------------------------
  // Save-slot mutations (turn writes, settings, label)
  // ---------------------------------------------------------------------------

  Future<void> setStatus(
    String uid,
    String saveId,
    SessionStatus status,
  ) async {
    debugPrint(
      '[SessionService] setStatus saveId=$saveId -> ${statusToString(status)}',
    );
    await _saveRef(uid, saveId).update({
      'status': statusToString(status),
      'updatedAt': FieldValue.serverTimestamp(),
    });
  }

  Future<void> updateDifficulty(
    String uid,
    String saveId,
    Difficulty difficulty,
  ) async {
    debugPrint(
      '[SessionService] updateDifficulty saveId=$saveId -> ${difficulty.name}',
    );
    await _saveRef(uid, saveId).update({
      'gameOptions.difficulty': difficulty.name,
      'updatedAt': FieldValue.serverTimestamp(),
    });
  }

  Future<void> renameSave(
    String uid,
    String saveId,
    String label,
  ) async {
    final trimmed = label.trim();
    debugPrint('[SessionService] renameSave saveId=$saveId -> "$trimmed"');
    await _saveRef(uid, saveId).update({
      'label': trimmed.isEmpty ? 'Untitled run' : trimmed,
      'updatedAt': FieldValue.serverTimestamp(),
    });
  }

  Future<void> touchLastPlayed(String uid, String saveId) async {
    debugPrint('[SessionService] touchLastPlayed saveId=$saveId');
    await _saveRef(uid, saveId).update({
      'lastPlayedAt': FieldValue.serverTimestamp(),
    });
  }

  Future<void> deleteSave(String uid, String saveId) async {
    debugPrint('[SessionService] deleteSave saveId=$saveId');
    await _saveRef(uid, saveId).delete();
  }

  /// Rewrites the denormalized [WorldRef] when a `latest`-mode save catches
  /// up to a newer published version. Only the world-derived fields move;
  /// player state / history / scene are untouched.
  Future<void> updateWorldRef({
    required String uid,
    required String saveId,
    required WorldRef newRef,
  }) async {
    debugPrint(
      '[SessionService] updateWorldRef saveId=$saveId -> '
      'version=${newRef.versionId} digestLen=${newRef.settingDigest.length}',
    );
    await _saveRef(uid, saveId).update({
      'worldRef': newRef.toMap(),
      'updatedAt': FieldValue.serverTimestamp(),
    });
  }

  /// Applies a full turn result returned by the story engine.
  Future<void> applyTurnResult({
    required String uid,
    required String saveId,
    required String action,
    required String narrativeText,
    required PlayerState updatedState,
    required List<Choice> nextChoices,
    required int newTurn,
    required List<HistoryEntry> updatedHistory,
    required int damageDelta,
    WildcardEvent? wildcard,
    List<PowerManifestEntry> powerManifest = const <PowerManifestEntry>[],
    SessionStatus nextStatus = SessionStatus.idle,
  }) async {
    debugPrint(
      '[SessionService] applyTurnResult saveId=$saveId turn=$newTurn '
      'damage_delta=$damageDelta wildcard=${wildcard?.label} '
      'power_manifest=${powerManifest.length}',
    );
    await _saveRef(uid, saveId).update({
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
        'power_manifest': powerManifest.map((e) => e.toMap()).toList(),
      },
      'history': updatedHistory.map((h) => h.toMap()).toList(),
      'updatedAt': FieldValue.serverTimestamp(),
      'lastPlayedAt': FieldValue.serverTimestamp(),
    });
  }

  /// Restores a previous snapshot in-place (Rewind death model).
  Future<void> applyRewind({
    required String uid,
    required String saveId,
    required PlayerState revertedState,
    required int newTurn,
    required List<HistoryEntry> trimmedHistory,
    required String narrativeText,
    required List<Choice> nextChoices,
  }) async {
    debugPrint(
      '[SessionService] applyRewind saveId=$saveId -> turn=$newTurn',
    );
    await _saveRef(uid, saveId).update({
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
        'power_manifest': const <Map<String, dynamic>>[],
      },
      'history': trimmedHistory.map((h) => h.toMap()).toList(),
      'updatedAt': FieldValue.serverTimestamp(),
      'lastPlayedAt': FieldValue.serverTimestamp(),
    });
  }

  // ---------------------------------------------------------------------------
  // Helpers (reused by both legacy migration and the in-process creators)
  // ---------------------------------------------------------------------------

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

  /// Computes the up-to-date [WorldRef] for [version] under [world]. Exposed
  /// so the provider can refresh latest-mode saves without re-implementing
  /// the digest assembly.
  WorldRef buildWorldRef(World world, WorldVersion version) {
    return WorldRef(
      worldId: world.id,
      versionId: version.versionId,
      title: world.title,
      tone: version.tone.name,
      themes: version.themes,
      settingDigest: _buildSettingDigest(version),
    );
  }
}
