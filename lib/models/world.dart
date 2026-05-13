import 'package:cloud_firestore/cloud_firestore.dart';

import 'game_options.dart' show Difficulty;

/// Visibility tier for a world doc (PRD §8.3).
enum WorldVisibility { private, unlisted, public }

WorldVisibility _visibilityFromString(String? raw) {
  for (final v in WorldVisibility.values) {
    if (v.name == raw) return v;
  }
  return WorldVisibility.private;
}

/// Curated genre catalog. Free-form `detailTags` on the World cover anything
/// that doesn't fit a category.
enum WorldGenre {
  fantasy,
  sciFi,
  horror,
  mystery,
  sliceOfLife,
  postApocalyptic,
  urban,
  historical,
  other,
}

WorldGenre _genreFromString(String? raw) {
  for (final g in WorldGenre.values) {
    if (g.name == raw) return g;
  }
  return WorldGenre.other;
}

/// Overall narrative tone (PRD §8.5).
enum WorldTone {
  lighthearted,
  balanced,
  grim,
  romantic,
  comedic,
  philosophical,
}

WorldTone _toneFromString(String? raw) {
  for (final t in WorldTone.values) {
    if (t.name == raw) return t;
  }
  return WorldTone.balanced;
}

/// Discovery-counters subdocument (PRD §10.2).
class WorldStats {
  final int plays;
  final int favorites;
  final int reports;

  const WorldStats({
    this.plays = 0,
    this.favorites = 0,
    this.reports = 0,
  });

  factory WorldStats.fromMap(Map<String, dynamic>? map) {
    if (map == null) return const WorldStats();
    return WorldStats(
      plays: (map['plays'] as num?)?.toInt() ?? 0,
      favorites: (map['favorites'] as num?)?.toInt() ?? 0,
      reports: (map['reports'] as num?)?.toInt() ?? 0,
    );
  }

  Map<String, dynamic> toMap() => {
        'plays': plays,
        'favorites': favorites,
        'reports': reports,
      };
}

/// Top-level `worlds/{worldId}` document — Identity & Discovery only (PRD §8.1).
/// Setting/Lore + Player Setup live in `worlds/{worldId}/versions/{versionId}`.
class World {
  final String id;
  final String title;
  final String shortDescription;
  final String longDescription;
  final WorldVisibility visibility;
  final List<String> tagCategories;
  final List<String> detailTags;
  final String authorUid;
  final String authorHandle;
  final String authorDisplayName;
  final String? currentVersionId;
  final WorldStats stats;
  final DateTime? createdAt;
  final DateTime? updatedAt;

  /// True when this world was seeded as a curated preset (denormalized for UI
  /// badging). Not enforced by rules.
  final bool isPreset;

  /// Optional author draft (PRD §8.2). Parse with [WorldDraft.fromMap].
  final Map<String, dynamic>? draftMap;

  const World({
    required this.id,
    required this.title,
    required this.shortDescription,
    required this.longDescription,
    required this.visibility,
    required this.tagCategories,
    required this.detailTags,
    required this.authorUid,
    required this.authorHandle,
    required this.authorDisplayName,
    required this.currentVersionId,
    required this.stats,
    required this.createdAt,
    required this.updatedAt,
    this.isPreset = false,
    this.draftMap,
  });

  factory World.fromSnapshot(DocumentSnapshot<Map<String, dynamic>> snap) {
    final data = snap.data() ?? const <String, dynamic>{};
    return World(
      id: snap.id,
      title: (data['title'] as String?) ?? '',
      shortDescription: (data['shortDescription'] as String?) ?? '',
      longDescription: (data['longDescription'] as String?) ?? '',
      visibility: _visibilityFromString(data['visibility'] as String?),
      tagCategories:
          (data['tagCategories'] as List?)?.cast<String>() ?? const <String>[],
      detailTags:
          (data['detailTags'] as List?)?.cast<String>() ?? const <String>[],
      authorUid: (data['authorUid'] as String?) ?? '',
      authorHandle: (data['authorHandle'] as String?) ?? '',
      authorDisplayName: (data['authorDisplayName'] as String?) ?? '',
      currentVersionId: data['currentVersionId'] as String?,
      stats: WorldStats.fromMap((data['stats'] as Map?)?.cast<String, dynamic>()),
      createdAt: (data['createdAt'] as Timestamp?)?.toDate(),
      updatedAt: (data['updatedAt'] as Timestamp?)?.toDate(),
      isPreset: (data['isPreset'] as bool?) ?? false,
      draftMap: (data['draft'] is Map)
          ? (data['draft'] as Map).cast<String, dynamic>()
          : null,
    );
  }

  Map<String, dynamic> toCreateMap() => {
        'title': title,
        'shortDescription': shortDescription,
        'longDescription': longDescription,
        'visibility': visibility.name,
        'tagCategories': tagCategories,
        'detailTags': detailTags,
        'authorUid': authorUid,
        'authorHandle': authorHandle,
        'authorDisplayName': authorDisplayName,
        'currentVersionId': currentVersionId,
        'stats': stats.toMap(),
        'isPreset': isPreset,
        'createdAt': FieldValue.serverTimestamp(),
        'updatedAt': FieldValue.serverTimestamp(),
      };
}

/// Immutable `worlds/{worldId}/versions/{versionId}` doc carrying Setting/Lore
/// + Player Setup (PRD §8.1 + §8.2).
class WorldVersion {
  final String worldId;
  final String versionId;

  // Setting & Lore
  final WorldGenre genre;
  final WorldTone tone;
  final List<String> themes;
  final String timePeriod;
  final String magicSystem;
  final String technologyLevel;
  final List<String> factions;
  final List<String> importantLocations;
  final String worldOverview;

  // Player Setup
  final String playerStartingDescription;
  final String playerStartingLocation;
  final List<String> playerStartingInventory;
  final int playerStartingHealth;
  final Difficulty? difficultyOverride;

  final String authorUid;
  final DateTime? createdAt;

  const WorldVersion({
    required this.worldId,
    required this.versionId,
    required this.genre,
    required this.tone,
    required this.themes,
    required this.timePeriod,
    required this.magicSystem,
    required this.technologyLevel,
    required this.factions,
    required this.importantLocations,
    required this.worldOverview,
    required this.playerStartingDescription,
    required this.playerStartingLocation,
    required this.playerStartingInventory,
    required this.playerStartingHealth,
    required this.difficultyOverride,
    required this.authorUid,
    required this.createdAt,
  });

  factory WorldVersion.fromSnapshot(
    String worldId,
    DocumentSnapshot<Map<String, dynamic>> snap,
  ) {
    final data = snap.data() ?? const <String, dynamic>{};
    Difficulty? diff;
    final rawDiff = data['difficultyOverride'] as String?;
    if (rawDiff != null) {
      for (final d in Difficulty.values) {
        if (d.name == rawDiff) {
          diff = d;
          break;
        }
      }
    }
    return WorldVersion(
      worldId: worldId,
      versionId: snap.id,
      genre: _genreFromString(data['genre'] as String?),
      tone: _toneFromString(data['tone'] as String?),
      themes: (data['themes'] as List?)?.cast<String>() ?? const <String>[],
      timePeriod: (data['timePeriod'] as String?) ?? '',
      magicSystem: (data['magicSystem'] as String?) ?? '',
      technologyLevel: (data['technologyLevel'] as String?) ?? '',
      factions:
          (data['factions'] as List?)?.cast<String>() ?? const <String>[],
      importantLocations:
          (data['importantLocations'] as List?)?.cast<String>() ??
              const <String>[],
      worldOverview: (data['worldOverview'] as String?) ?? '',
      playerStartingDescription:
          (data['playerStartingDescription'] as String?) ?? '',
      playerStartingLocation:
          (data['playerStartingLocation'] as String?) ?? 'Unknown',
      playerStartingInventory:
          (data['playerStartingInventory'] as List?)?.cast<String>() ??
              const <String>[],
      playerStartingHealth:
          (data['playerStartingHealth'] as num?)?.toInt() ?? 100,
      difficultyOverride: diff,
      authorUid: (data['authorUid'] as String?) ?? '',
      createdAt: (data['createdAt'] as Timestamp?)?.toDate(),
    );
  }

  Map<String, dynamic> toCreateMap() => {
        'genre': genre.name,
        'tone': tone.name,
        'themes': themes,
        'timePeriod': timePeriod,
        'magicSystem': magicSystem,
        'technologyLevel': technologyLevel,
        'factions': factions,
        'importantLocations': importantLocations,
        'worldOverview': worldOverview,
        'playerStartingDescription': playerStartingDescription,
        'playerStartingLocation': playerStartingLocation,
        'playerStartingInventory': playerStartingInventory,
        'playerStartingHealth': playerStartingHealth,
        'difficultyOverride': difficultyOverride?.name,
        'authorUid': authorUid,
        'createdAt': FieldValue.serverTimestamp(),
      };
}
