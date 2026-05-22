import 'package:cloud_firestore/cloud_firestore.dart';
import 'package:flutter/foundation.dart';

import '../data/preset_worlds.dart';
import '../models/player_grant.dart';
import '../models/user_profile.dart';
import '../models/world.dart';
import '../models/world_draft.dart';

/// Firestore CRUD + discovery for `worlds/{worldId}` and its versions.
class WorldService {
  WorldService({FirebaseFirestore? firestore})
      : _db = firestore ?? FirebaseFirestore.instance;

  final FirebaseFirestore _db;

  CollectionReference<Map<String, dynamic>> get _worlds =>
      _db.collection('worlds');

  // ---------------------------------------------------------------------------
  // Reads
  // ---------------------------------------------------------------------------

  /// Realtime stream of public worlds, newest first. No filtering / no pagination
  /// at MVP — Stage 7 will add filters + counters-based sort.
  Stream<List<World>> watchPublicWorlds() {
    return _worlds
        .where('visibility', isEqualTo: 'public')
        .orderBy('createdAt', descending: true)
        .snapshots()
        .map((qs) => qs.docs.map(World.fromSnapshot).toList());
  }

  /// Worlds created by this user (any visibility). Newest first.
  ///
  /// Requires a Firestore composite index on `(authorUid, createdAt desc)`.
  /// The console shows a link the first time this query runs.
  Stream<List<World>> watchWorldsAuthoredBy(String authorUid) {
    return _worlds
        .where('authorUid', isEqualTo: authorUid)
        .orderBy('createdAt', descending: true)
        .snapshots()
        .map((qs) => qs.docs.map(World.fromSnapshot).toList());
  }

  Stream<World?> watchWorld(String worldId) {
    return _worlds.doc(worldId).snapshots().map((snap) {
      if (!snap.exists) return null;
      return World.fromSnapshot(snap);
    });
  }

  Future<World?> getWorld(String worldId) async {
    final snap = await _worlds.doc(worldId).get();
    if (!snap.exists) return null;
    return World.fromSnapshot(snap);
  }

  Future<WorldVersion?> getVersion(String worldId, String versionId) async {
    final snap =
        await _worlds.doc(worldId).collection('versions').doc(versionId).get();
    if (!snap.exists) return null;
    return WorldVersion.fromSnapshot(worldId, snap);
  }

  /// Streams the currently-pointed version doc, following `currentVersionId`
  /// on the parent world. Returns null while resolving or when missing.
  Stream<WorldVersion?> watchCurrentVersion(String worldId) {
    return watchWorld(worldId).asyncMap((world) async {
      if (world == null) return null;
      final vid = world.currentVersionId;
      if (vid == null) return null;
      return getVersion(worldId, vid);
    });
  }

  // ---------------------------------------------------------------------------
  // Seeding (PRD §10 / Stage 4)
  // ---------------------------------------------------------------------------

  /// Idempotently writes the curated preset worlds.
  ///
  /// Each preset has a stable [worldId] + [versionId], so re-running this
  /// overwrites with identical content (safe). The seeder's real handle /
  /// displayName from [author] are denormalized onto the world doc.
  ///
  /// Returns `(written, skipped)` counts: written = brand-new world docs,
  /// skipped = preset world doc already existed and was left untouched
  /// (we still refresh the version doc to fix typos in shipped presets).
  Future<({int written, int skipped})> seedPresets(UserProfile author) async {
    int written = 0;
    int skipped = 0;
    debugPrint(
      '[WorldService] seedPresets author=@${author.handle} (uid=${author.uid})',
    );
    for (final spec in kPresetWorlds) {
      final worldRef = _worlds.doc(spec.worldId);
      final versionRef = worldRef.collection('versions').doc(spec.versionId);

      final existing = await worldRef.get();
      if (existing.exists) {
        skipped++;
        // Refresh the version body so we can iterate on preset content without
        // bumping the doc id. Top-level doc (with its play/favorite counters)
        // is left alone.
        await versionRef.set(
          WorldVersion(
            worldId: spec.worldId,
            versionId: spec.versionId,
            genre: spec.genre,
            tone: spec.tone,
            themes: spec.themes,
            timePeriod: spec.timePeriod,
            powerSystems: spec.powerSystems,
            technologyLevel: spec.technologyLevel,
            factions: spec.factions,
            importantLocations: spec.importantLocations,
            worldOverview: spec.worldOverview,
            playerStartingDescription: spec.playerStartingDescription,
            playerStartingLocation: spec.playerStartingLocation,
            playerStartingInventory: spec.playerStartingInventory,
            playerStartingHealth: spec.playerStartingHealth,
            playerGrants: const <PlayerGrant>[],
            difficultyOverride: spec.difficultyOverride,
            authorUid: author.uid,
            createdAt: null,
          ).toCreateMap(),
        );
        debugPrint('[WorldService] Refreshed version ${spec.worldId}/${spec.versionId}');
        continue;
      }

      final world = World(
        id: spec.worldId,
        title: spec.title,
        shortDescription: spec.shortDescription,
        longDescription: spec.longDescription,
        visibility: spec.visibility,
        tagCategories: spec.tagCategories,
        detailTags: spec.detailTags,
        authorUid: author.uid,
        authorHandle: author.handle,
        authorDisplayName: author.displayName,
        currentVersionId: spec.versionId,
        stats: const WorldStats(),
        createdAt: null,
        updatedAt: null,
        isPreset: true,
      );

      final version = WorldVersion(
        worldId: spec.worldId,
        versionId: spec.versionId,
        genre: spec.genre,
        tone: spec.tone,
        themes: spec.themes,
        timePeriod: spec.timePeriod,
        powerSystems: spec.powerSystems,
        technologyLevel: spec.technologyLevel,
        factions: spec.factions,
        importantLocations: spec.importantLocations,
        worldOverview: spec.worldOverview,
        playerStartingDescription: spec.playerStartingDescription,
        playerStartingLocation: spec.playerStartingLocation,
        playerStartingInventory: spec.playerStartingInventory,
        playerStartingHealth: spec.playerStartingHealth,
        playerGrants: const <PlayerGrant>[],
        difficultyOverride: spec.difficultyOverride,
        authorUid: author.uid,
        createdAt: null,
      );

      final batch = _db.batch();
      batch.set(worldRef, world.toCreateMap());
      batch.set(versionRef, version.toCreateMap());
      await batch.commit();

      written++;
      debugPrint('[WorldService] Seeded preset world "${spec.title}"');
    }
    debugPrint(
      '[WorldService] seedPresets done: written=$written skipped=$skipped',
    );
    return (written: written, skipped: skipped);
  }

  // ---------------------------------------------------------------------------
  // Author world builder (Stage 5)
  // ---------------------------------------------------------------------------

  /// Creates a new private world with an empty-ish [WorldDraft] in `draft`.
  Future<String> createWorld({required UserProfile author}) async {
    final ref = _worlds.doc();
    final id = ref.id;
    final draft = WorldDraft.empty();
    debugPrint('[WorldService] createWorld id=$id uid=${author.uid}');
    await ref.set({
      'title': draft.title,
      'shortDescription': draft.tagline,
      'longDescription': draft.synopsis,
      'visibility': WorldVisibility.private.name,
      'tagCategories': draft.categories,
      'detailTags': WorldDraft.normalizeDetailTags(draft.detailTags),
      'authorUid': author.uid,
      'authorHandle': author.handle,
      'authorDisplayName': author.displayName,
      'currentVersionId': null,
      'stats': const WorldStats().toMap(),
      'isPreset': false,
      'draft': draft.toMap(),
      'createdAt': FieldValue.serverTimestamp(),
      'updatedAt': FieldValue.serverTimestamp(),
    });
    return id;
  }

  /// Persists the working draft + listing fields + [visibility].
  Future<void> saveDraft({
    required String worldId,
    required WorldDraft draft,
    required WorldVisibility visibility,
  }) async {
    final tags = WorldDraft.normalizeDetailTags(draft.detailTags);
    debugPrint('[WorldService] saveDraft $worldId');
    await _worlds.doc(worldId).update({
      'draft': draft.toMap(),
      'title': draft.title.trim().isEmpty ? 'Untitled world' : draft.title.trim(),
      'shortDescription': draft.tagline,
      'longDescription': draft.synopsis,
      'tagCategories':
          draft.categories.isEmpty ? <String>['Fantasy'] : draft.categories,
      'detailTags': tags,
      'visibility': visibility.name,
      'updatedAt': FieldValue.serverTimestamp(),
    });
  }

  /// Publishes current `draft` to a **new** [WorldVersion] and sets
  /// `currentVersionId`. Does not change [WorldDraft] in Firestore.
  Future<String> publishWorld({
    required String worldId,
    required String authorUid,
  }) async {
    final snap = await _worlds.doc(worldId).get();
    if (!snap.exists) {
      throw StateError('World not found');
    }
    final data = snap.data()!;
    if ((data['authorUid'] as String?) != authorUid) {
      throw StateError('Not the author of this world');
    }
    final draft = WorldDraft.fromMap(
      (data['draft'] as Map?)?.cast<String, dynamic>(),
    );
    final versionId = 'v_${DateTime.now().millisecondsSinceEpoch}';
    final version = draft.toWorldVersion(
      worldId: worldId,
      versionId: versionId,
      authorUid: authorUid,
    );

    final worldRef = _worlds.doc(worldId);
    final batch = _db.batch();
    batch.set(
      worldRef.collection('versions').doc(versionId),
      version.toCreateMap(),
    );
    batch.update(worldRef, {
      'currentVersionId': versionId,
      'title': draft.title.trim().isEmpty ? 'Untitled world' : draft.title.trim(),
      'shortDescription': draft.tagline,
      'longDescription': draft.synopsis,
      'tagCategories':
          draft.categories.isEmpty ? <String>['Fantasy'] : draft.categories,
      'detailTags': WorldDraft.normalizeDetailTags(draft.detailTags),
      'updatedAt': FieldValue.serverTimestamp(),
    });
    await batch.commit();
    debugPrint('[WorldService] publishWorld $worldId -> $versionId');
    return versionId;
  }

  /// Deletes a world authored by [authorUid], including all `versions/*` docs.
  ///
  /// Firestore does not cascade subcollection deletes automatically, so we
  /// delete versions in chunks first, then remove the parent world doc.
  Future<void> deleteWorld({
    required String worldId,
    required String authorUid,
  }) async {
    final worldRef = _worlds.doc(worldId);
    final snap = await worldRef.get();
    if (!snap.exists) {
      throw StateError('World not found');
    }
    final data = snap.data()!;
    if ((data['authorUid'] as String?) != authorUid) {
      throw StateError('Not the author of this world');
    }

    final versionsRef = worldRef.collection('versions');
    int deletedVersions = 0;
    while (true) {
      final page = await versionsRef.limit(400).get();
      if (page.docs.isEmpty) break;
      final batch = _db.batch();
      for (final doc in page.docs) {
        batch.delete(doc.reference);
      }
      await batch.commit();
      deletedVersions += page.docs.length;
    }

    await worldRef.delete();
    debugPrint(
      '[WorldService] deleteWorld $worldId deletedVersions=$deletedVersions',
    );
  }
}
