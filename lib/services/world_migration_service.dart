import 'package:cloud_firestore/cloud_firestore.dart';
import 'package:flutter/foundation.dart';

/// One-time data migration that rewrites worlds to the post-2026-05 schema:
///
///   1. Drop top-level `coverPrompt` from every draft.
///   2. Trim `tones: List<String>` (legacy multi-select) into a single
///      `tone: String` (first item); the legacy field is then deleted.
///   3. Per-`PowerSystem`, fold `costs` into `rules` and delete the legacy
///      `costs` key.
///
/// Idempotent — re-running on already-migrated docs is a no-op (nothing to
/// rewrite, nothing duplicated). Designed to be wired to a one-shot button
/// in Settings; once everyone's data is migrated this service can be deleted.
class WorldMigrationService {
  WorldMigrationService({FirebaseFirestore? firestore})
      : _db = firestore ?? FirebaseFirestore.instance;

  final FirebaseFirestore _db;

  /// Walks every world owned by [authorUid], plus each world's
  /// `versions/*` subcollection. Returns counts for the UI to show.
  Future<MigrationReport> migrateForUser(String authorUid) async {
    debugPrint('[Migration] start authorUid=$authorUid');
    final report = MigrationReport();

    final qs = await _db
        .collection('worlds')
        .where('authorUid', isEqualTo: authorUid)
        .get();
    debugPrint('[Migration] found ${qs.docs.length} world doc(s) for $authorUid');

    for (final worldSnap in qs.docs) {
      report.worldsScanned++;
      final wid = worldSnap.id;
      final data = worldSnap.data();

      final updates = _buildWorldDocUpdates(data);
      if (updates.isNotEmpty) {
        debugPrint(
          '[Migration] world $wid updates=${updates.keys.toList()} '
          '(draft=${updates.containsKey('draft')})',
        );
        await worldSnap.reference.update(updates);
        report.worldsUpdated++;
        if (updates.containsKey('draft')) report.draftsRewritten++;
      } else {
        debugPrint('[Migration] world $wid already up-to-date (top-level)');
      }

      // Versions subcollection — rewrite power systems in place.
      final versionsSnap =
          await worldSnap.reference.collection('versions').get();
      for (final versionSnap in versionsSnap.docs) {
        report.versionsScanned++;
        final vid = versionSnap.id;
        final vData = versionSnap.data();
        final vUpdates = _buildVersionDocUpdates(vData);
        if (vUpdates.isNotEmpty) {
          debugPrint(
            '[Migration] version $wid/$vid updates=${vUpdates.keys.toList()}',
          );
          await versionSnap.reference.update(vUpdates);
          report.versionsUpdated++;
        } else {
          debugPrint('[Migration] version $wid/$vid already up-to-date');
        }
      }
    }

    debugPrint('[Migration] done $report');
    return report;
  }

  /// Builds the patch for the top-level world doc:
  /// - delete `coverPrompt` if present (legacy at top-level — defensive),
  /// - rewrite the embedded `draft` map with the new schema if needed.
  Map<String, dynamic> _buildWorldDocUpdates(Map<String, dynamic> data) {
    final updates = <String, dynamic>{};

    if (data.containsKey('coverPrompt')) {
      updates['coverPrompt'] = FieldValue.delete();
    }

    final draftRaw = data['draft'];
    if (draftRaw is Map) {
      final draft = draftRaw.cast<String, dynamic>();
      final newDraft = _migrateDraft(draft);
      if (newDraft != null) {
        updates['draft'] = newDraft;
      }
    }

    return updates;
  }

  /// Returns a new draft map if anything changed, or null if it was already
  /// in the new shape (so we can skip the write).
  Map<String, dynamic>? _migrateDraft(Map<String, dynamic> draft) {
    final next = Map<String, dynamic>.from(draft);
    bool changed = false;

    if (next.containsKey('coverPrompt')) {
      next.remove('coverPrompt');
      changed = true;
    }

    if (next.containsKey('tones')) {
      final raw = next['tones'];
      String? firstTone;
      if (raw is List) {
        for (final t in raw) {
          if (t is String && t.trim().isNotEmpty) {
            firstTone = t.trim();
            break;
          }
        }
      }
      next.remove('tones');
      // Only set tone if not already present — never overwrite a hand-typed value.
      if ((next['tone'] is! String) ||
          (next['tone'] as String).trim().isEmpty) {
        next['tone'] = firstTone ?? 'Mysterious';
      }
      changed = true;
    }

    final powers = next['powerSystems'];
    if (powers is List) {
      final rewritten = <Map<String, dynamic>>[];
      bool powersChanged = false;
      for (final p in powers) {
        if (p is! Map) {
          rewritten.add(<String, dynamic>{});
          continue;
        }
        final pm = p.cast<String, dynamic>();
        final mp = _migratePowerSystem(pm);
        if (mp != null) {
          powersChanged = true;
          rewritten.add(mp);
        } else {
          rewritten.add(pm);
        }
      }
      if (powersChanged) {
        next['powerSystems'] = rewritten;
        changed = true;
      }
    }

    return changed ? next : null;
  }

  /// Returns a new map for a power system if anything changed, else null.
  Map<String, dynamic>? _migratePowerSystem(Map<String, dynamic> p) {
    if (!p.containsKey('costs')) return null;
    final next = Map<String, dynamic>.from(p);
    final costs = (next['costs'] as String?)?.trim() ?? '';
    final rules = (next['rules'] as String?) ?? '';
    next.remove('costs');
    if (costs.isEmpty) {
      // Just dropping the empty legacy field is enough.
      return next;
    }
    final marker = 'Costs: $costs';
    if (rules.contains(marker)) {
      // Already merged — nothing to prepend.
      return next;
    }
    next['rules'] = rules.trim().isEmpty ? marker : '$marker\n\n${rules.trim()}';
    return next;
  }

  /// Patches a published `versions/{vid}` doc in place. Only rewrites
  /// `powerSystems` — the version's `tone` is already a single enum, and
  /// `coverPrompt` is not stored on versions.
  Map<String, dynamic> _buildVersionDocUpdates(Map<String, dynamic> v) {
    final updates = <String, dynamic>{};
    final powers = v['powerSystems'];
    if (powers is List) {
      final rewritten = <Map<String, dynamic>>[];
      bool changed = false;
      for (final p in powers) {
        if (p is! Map) {
          rewritten.add(<String, dynamic>{});
          continue;
        }
        final pm = p.cast<String, dynamic>();
        final mp = _migratePowerSystem(pm);
        if (mp != null) {
          changed = true;
          rewritten.add(mp);
        } else {
          rewritten.add(pm);
        }
      }
      if (changed) {
        updates['powerSystems'] = rewritten;
      }
    }
    return updates;
  }
}

class MigrationReport {
  int worldsScanned = 0;
  int worldsUpdated = 0;
  int draftsRewritten = 0;
  int versionsScanned = 0;
  int versionsUpdated = 0;

  @override
  String toString() =>
      'worldsScanned=$worldsScanned worldsUpdated=$worldsUpdated '
      'draftsRewritten=$draftsRewritten '
      'versionsScanned=$versionsScanned versionsUpdated=$versionsUpdated';
}
