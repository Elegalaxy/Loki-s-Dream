import 'package:cloud_firestore/cloud_firestore.dart';
import 'package:flutter/foundation.dart';

import '../models/session.dart';

/// One-shot, idempotent migration of the pre-Stage-6 single-save doc at
/// `sessions/{uid}` into `sessions/{uid}/saves/legacy`.
///
/// Stage 6 (PRD §9 / Save Slot System) replaces the single-session model
/// with `sessions/{uid}/saves/{saveId}`. The first time the app boots after
/// Stage 6 ships, this service walks the user's existing top-level session
/// doc — if any — and lifts it into a new `saves/legacy` slot so the player
/// doesn't lose an in-progress game.
///
/// Behavior:
///   * Skips if the top-level doc has no recognizable Stage 1-5 fields.
///   * Skips if `saves/legacy` already exists (re-running is a no-op).
///   * Forces `status` to `idle` if the legacy doc was mid-turn
///     (`processing_action`), so the migrated save is interactable on first
///     launch (mid-turn LLM call cannot be recovered).
///   * After the copy succeeds, deletes the parent `sessions/{uid}` doc.
///     Firestore preserves the `saves/*` subcollection.
///
/// Once everyone's data is migrated this service can be deleted.
class SessionMigrationService {
  SessionMigrationService({FirebaseFirestore? firestore})
      : _db = firestore ?? FirebaseFirestore.instance;

  final FirebaseFirestore _db;

  DocumentReference<Map<String, dynamic>> _legacyDocRef(String uid) =>
      _db.collection('sessions').doc(uid);

  DocumentReference<Map<String, dynamic>> _saveRef(String uid, String saveId) =>
      _legacyDocRef(uid).collection('saves').doc(saveId);

  /// Runs the migration for [uid]. Returns a small report so callers can log
  /// what happened. Never throws on a "nothing to do" path.
  Future<MigrationReport> migrateForUser(String uid) async {
    debugPrint('[SessionMigration] start uid=$uid');
    final legacySnap = await _legacyDocRef(uid).get();
    if (!legacySnap.exists) {
      debugPrint('[SessionMigration] skip: no legacy doc at sessions/$uid');
      return MigrationReport.skipped(reason: 'no legacy doc');
    }
    final data = legacySnap.data();
    if (data == null || !_looksLikeLegacySession(data)) {
      debugPrint(
        '[SessionMigration] skip: doc exists but has no Stage 1-5 fields',
      );
      return MigrationReport.skipped(reason: 'no legacy fields');
    }

    const legacySaveId = 'legacy';
    final existingLegacy = await _saveRef(uid, legacySaveId).get();
    if (existingLegacy.exists) {
      debugPrint(
        '[SessionMigration] saves/legacy already present; only cleaning parent doc',
      );
      await _legacyDocRef(uid).delete();
      return MigrationReport.legacyOnly();
    }

    // Build the new save payload. We preserve every Stage 1-5 field that
    // matters at runtime and tack on the Stage 6 metadata.
    final wasMidTurn = data['status'] == 'processing_action';
    final rawWorldRef = (data['worldRef'] as Map?)?.cast<String, dynamic>();
    final inferredWorldId = (rawWorldRef?['worldId'] as String?) ?? '';
    final inferredVersionId = (rawWorldRef?['versionId'] as String?) ?? '';
    final inferredWorldTitle =
        (rawWorldRef?['title'] as String?)?.trim() ?? '';
    final currentTurn = (data['current_turn'] as num?)?.toInt() ?? 0;

    // Legacy saves had no notion of "latest" vs "pinned"; if a versionId is
    // already stamped on the doc we treat that as a pin. Otherwise default
    // to `latest` so future publishes flow in automatically.
    final inferredVersionMode = inferredVersionId.isEmpty
        ? VersionMode.latest
        : VersionMode.pinned;

    final label = _buildLegacyLabel(inferredWorldTitle, currentTurn);

    final payload = <String, dynamic>{
      ...data,
      'saveId': legacySaveId,
      'label': label,
      'worldId': inferredWorldId,
      'versionMode': inferredVersionMode.name,
      if (inferredVersionMode == VersionMode.pinned)
        'pinnedVersionId': inferredVersionId,
      if (wasMidTurn) 'status': 'idle',
      'createdAt': FieldValue.serverTimestamp(),
      'updatedAt': FieldValue.serverTimestamp(),
      'lastPlayedAt': FieldValue.serverTimestamp(),
    };

    debugPrint(
      '[SessionMigration] writing saves/legacy '
      '(worldId="$inferredWorldId", versionMode=${inferredVersionMode.name}, '
      'wasMidTurn=$wasMidTurn, turn=$currentTurn)',
    );

    final batch = _db.batch();
    batch.set(_saveRef(uid, legacySaveId), payload);
    batch.delete(_legacyDocRef(uid));
    await batch.commit();

    debugPrint('[SessionMigration] done uid=$uid');
    return MigrationReport.migrated(
      saveId: legacySaveId,
      wasMidTurn: wasMidTurn,
    );
  }

  /// Heuristic check that the doc actually carries Stage 1-5 fields, vs being
  /// some unrelated record left at `sessions/{uid}` by hand.
  bool _looksLikeLegacySession(Map<String, dynamic> data) {
    return data.containsKey('status') ||
        data.containsKey('current_turn') ||
        data.containsKey('player_state') ||
        data.containsKey('current_scene');
  }

  String _buildLegacyLabel(String worldTitle, int turn) {
    final base = worldTitle.isEmpty ? 'Legacy save' : 'Legacy: $worldTitle';
    if (turn <= 0) return base;
    return '$base (turn $turn)';
  }
}

/// Outcome of [SessionMigrationService.migrateForUser]. Cheap value object.
class MigrationReport {
  final bool migrated;
  final bool legacyDocOnly;
  final String? saveId;
  final bool wasMidTurn;
  final String? skipReason;

  const MigrationReport._({
    required this.migrated,
    required this.legacyDocOnly,
    required this.saveId,
    required this.wasMidTurn,
    required this.skipReason,
  });

  factory MigrationReport.migrated({
    required String saveId,
    required bool wasMidTurn,
  }) =>
      MigrationReport._(
        migrated: true,
        legacyDocOnly: false,
        saveId: saveId,
        wasMidTurn: wasMidTurn,
        skipReason: null,
      );

  factory MigrationReport.legacyOnly() => const MigrationReport._(
        migrated: false,
        legacyDocOnly: true,
        saveId: 'legacy',
        wasMidTurn: false,
        skipReason: 'saves/legacy already existed',
      );

  factory MigrationReport.skipped({required String reason}) =>
      MigrationReport._(
        migrated: false,
        legacyDocOnly: false,
        saveId: null,
        wasMidTurn: false,
        skipReason: reason,
      );

  @override
  String toString() =>
      'MigrationReport(migrated=$migrated, legacyDocOnly=$legacyDocOnly, '
      'saveId=$saveId, wasMidTurn=$wasMidTurn, skipReason=$skipReason)';
}
