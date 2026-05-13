import 'world.dart';

/// PRD §8.1 working copy stored at `worlds/{worldId}.draft` (map).
class WorldDraft {
  final String title;
  final String tagline;
  final String synopsis;
  final String coverPrompt;
  final List<String> categories;
  final List<String> detailTags;

  final String era;
  final String techLevel; // WorldTechLevel.name
  final String magicPreset; // none | rare | common | wild | custom
  final String magicCustom;
  final List<String> tones;
  final List<String> themes;
  final List<String> factions;
  final String cosmology;
  final String languagesCultures;
  final String loreCanon;

  final String playerName;
  final String playerArchetype; // warrior | scholar | rogue | drifter | chosen | custom
  final String playerArchetypeCustom;
  final String backstory;
  final String startingLocation;
  final List<String> startingInventory;
  final int startingHealth;
  final String abilities;
  final String goals;

  const WorldDraft({
    required this.title,
    required this.tagline,
    required this.synopsis,
    required this.coverPrompt,
    required this.categories,
    required this.detailTags,
    required this.era,
    required this.techLevel,
    required this.magicPreset,
    required this.magicCustom,
    required this.tones,
    required this.themes,
    required this.factions,
    required this.cosmology,
    required this.languagesCultures,
    required this.loreCanon,
    required this.playerName,
    required this.playerArchetype,
    required this.playerArchetypeCustom,
    required this.backstory,
    required this.startingLocation,
    required this.startingInventory,
    required this.startingHealth,
    required this.abilities,
    required this.goals,
  });

  factory WorldDraft.empty() => WorldDraft(
        title: 'Untitled world',
        tagline: '',
        synopsis: '',
        coverPrompt: '',
        categories: ['Fantasy'],
        detailTags: const [],
        era: '',
        techLevel: WorldTechLevel.medieval.name,
        magicPreset: 'none',
        magicCustom: '',
        tones: const ['Mysterious'],
        themes: const ['Exploration'],
        factions: const [],
        cosmology: '',
        languagesCultures: '',
        loreCanon: '',
        playerName: 'the traveler',
        playerArchetype: 'drifter',
        playerArchetypeCustom: '',
        backstory: '',
        startingLocation: 'Unknown',
        startingInventory: const [],
        startingHealth: 100,
        abilities: '',
        goals: '',
      );

  factory WorldDraft.fromMap(Map<String, dynamic>? map) {
    if (map == null || map.isEmpty) return WorldDraft.empty();
    List<String> listOf(String key) =>
        (map[key] as List?)?.cast<String>() ?? const <String>[];
    return WorldDraft(
      title: (map['title'] as String?) ?? 'Untitled world',
      tagline: (map['tagline'] as String?) ?? '',
      synopsis: (map['synopsis'] as String?) ?? '',
      coverPrompt: (map['coverPrompt'] as String?) ?? '',
      categories: listOf('categories').isEmpty ? ['Fantasy'] : listOf('categories'),
      detailTags: listOf('detailTags'),
      era: (map['era'] as String?) ?? '',
      techLevel:
          (map['techLevel'] as String?) ?? WorldTechLevel.medieval.name,
      magicPreset: (map['magicPreset'] as String?) ?? 'none',
      magicCustom: (map['magicCustom'] as String?) ?? '',
      tones: listOf('tones').isEmpty ? const ['Mysterious'] : listOf('tones'),
      themes:
          listOf('themes').isEmpty ? const ['Exploration'] : listOf('themes'),
      factions: listOf('factions'),
      cosmology: (map['cosmology'] as String?) ?? '',
      languagesCultures: (map['languagesCultures'] as String?) ?? '',
      loreCanon: (map['loreCanon'] as String?) ?? '',
      playerName: (map['playerName'] as String?) ?? 'the traveler',
      playerArchetype: (map['playerArchetype'] as String?) ?? 'drifter',
      playerArchetypeCustom: (map['playerArchetypeCustom'] as String?) ?? '',
      backstory: (map['backstory'] as String?) ?? '',
      startingLocation: (map['startingLocation'] as String?) ?? 'Unknown',
      startingInventory: listOf('startingInventory'),
      startingHealth: (map['startingHealth'] as num?)?.toInt().clamp(1, 100) ??
          100,
      abilities: (map['abilities'] as String?) ?? '',
      goals: (map['goals'] as String?) ?? '',
    );
  }

  Map<String, dynamic> toMap() => {
        'title': title,
        'tagline': tagline,
        'synopsis': synopsis,
        'coverPrompt': coverPrompt,
        'categories': categories,
        'detailTags': detailTags,
        'era': era,
        'techLevel': techLevel,
        'magicPreset': magicPreset,
        'magicCustom': magicCustom,
        'tones': tones,
        'themes': themes,
        'factions': factions,
        'cosmology': cosmology,
        'languagesCultures': languagesCultures,
        'loreCanon': loreCanon,
        'playerName': playerName,
        'playerArchetype': playerArchetype,
        'playerArchetypeCustom': playerArchetypeCustom,
        'backstory': backstory,
        'startingLocation': startingLocation,
        'startingInventory': startingInventory,
        'startingHealth': startingHealth,
        'abilities': abilities,
        'goals': goals,
      };

  /// Normalize detail tags: lowercase, hyphenated, max 10.
  static List<String> normalizeDetailTags(List<String> raw) {
    final out = <String>[];
    for (final s in raw) {
      final t = s
          .trim()
          .toLowerCase()
          .replaceAll(RegExp(r'\s+'), '-')
          .replaceAll(RegExp(r'[^a-z0-9\-]'), '');
      if (t.isNotEmpty && !out.contains(t)) out.add(t);
      if (out.length >= 10) break;
    }
    return out;
  }

  String get effectiveMagic {
    if (magicPreset == 'custom' && magicCustom.trim().isNotEmpty) {
      return magicCustom.trim();
    }
    return magicPreset;
  }

  String get effectiveArchetypeLabel {
    if (playerArchetype == 'custom' &&
        playerArchetypeCustom.trim().isNotEmpty) {
      return playerArchetypeCustom.trim();
    }
    return playerArchetype;
  }

  /// Builds runnable `WorldVersion` + listing-hint fields used by [WorldService.publishWorld].
  WorldVersion toWorldVersion({
    required String worldId,
    required String versionId,
    required String authorUid,
  }) {
    final overview = StringBuffer();
    if (loreCanon.trim().isNotEmpty) {
      overview.writeln(loreCanon.trim());
    }
    if (cosmology.trim().isNotEmpty) {
      overview.writeln('\nCosmology: ${cosmology.trim()}');
    }
    if (languagesCultures.trim().isNotEmpty) {
      overview.writeln('\nLanguages & cultures: ${languagesCultures.trim()}');
    }
    if (abilities.trim().isNotEmpty) {
      overview.writeln('\nSuggested abilities: ${abilities.trim()}');
    }
    if (goals.trim().isNotEmpty) {
      overview.writeln('\nPlayer goals hint: ${goals.trim()}');
    }
    final desc = StringBuffer();
    desc.writeln('You are $playerName ($effectiveArchetypeLabel).');
    if (backstory.trim().isNotEmpty) {
      desc.writeln(backstory.trim());
    }
    if (coverPrompt.trim().isNotEmpty) {
      desc.writeln('\n(Visual tone: ${coverPrompt.trim()})');
    }

    return WorldVersion(
      worldId: worldId,
      versionId: versionId,
      genre: WorldGenreMapper.fromCategories(categories),
      tone: WorldToneMapper.fromPicks(tones),
      themes: List<String>.from(themes),
      timePeriod: era.trim().isEmpty ? 'Unspecified era' : era.trim(),
      magicSystem: effectiveMagic,
      technologyLevel: worldTechLevelLabelFromName(techLevel),
      factions: List<String>.from(factions),
      importantLocations: const [],
      worldOverview:
          overview.toString().trim().isEmpty ? synopsis : overview.toString(),
      playerStartingDescription: desc.toString().trim(),
      playerStartingLocation:
          startingLocation.trim().isEmpty ? 'Unknown' : startingLocation.trim(),
      playerStartingInventory: List<String>.from(startingInventory),
      playerStartingHealth: startingHealth,
      difficultyOverride: null,
      authorUid: authorUid,
      createdAt: null,
    );
  }
}

/// PRD tech-level enum (stored as [Enum.name]).
enum WorldTechLevel {
  stoneAge,
  medieval,
  renaissance,
  industrial,
  modern,
  futuristic,
  mixed,
}

String worldTechLevelLabelFromName(String name) {
  for (final t in WorldTechLevel.values) {
    if (t.name == name) {
      switch (t) {
        case WorldTechLevel.stoneAge:
          return 'Stone-age';
        case WorldTechLevel.medieval:
          return 'Medieval';
        case WorldTechLevel.renaissance:
          return 'Renaissance';
        case WorldTechLevel.industrial:
          return 'Industrial';
        case WorldTechLevel.modern:
          return 'Modern';
        case WorldTechLevel.futuristic:
          return 'Futuristic';
        case WorldTechLevel.mixed:
          return 'Mixed';
      }
    }
  }
  return name;
}

class WorldGenreMapper {
  static WorldGenre fromCategories(List<String> cats) {
    for (final c in cats) {
      final lower = c.toLowerCase();
      if (lower.contains('fantasy')) return WorldGenre.fantasy;
      if (lower.contains('sci')) return WorldGenre.sciFi;
      if (lower.contains('horror')) return WorldGenre.horror;
      if (lower.contains('mystery')) return WorldGenre.mystery;
      if (lower.contains('slice')) return WorldGenre.sliceOfLife;
      if (lower.contains('post')) return WorldGenre.postApocalyptic;
      if (lower.contains('urban')) return WorldGenre.urban;
      if (lower.contains('histor')) return WorldGenre.historical;
    }
    return WorldGenre.other;
  }
}

class WorldToneMapper {
  static WorldTone fromPicks(List<String> picks) {
    if (picks.isEmpty) return WorldTone.balanced;
    final key = picks.first.toLowerCase();
    const m = {
      'dark': WorldTone.grim,
      'grim': WorldTone.grim,
      'whimsical': WorldTone.lighthearted,
      'heroic': WorldTone.balanced,
      'tragic': WorldTone.grim,
      'comedic': WorldTone.comedic,
      'romantic': WorldTone.romantic,
      'mysterious': WorldTone.philosophical,
    };
    return m[key] ?? WorldTone.balanced;
  }
}
