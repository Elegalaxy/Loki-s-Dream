import 'package:flutter/foundation.dart';

import 'player_grant.dart';
import 'power_system.dart';
import 'world.dart';

/// PRD §8.1 working copy stored at `worlds/{worldId}.draft` (map).
///
/// Magic note: the legacy single `magicPreset` + `magicCustom` pair has been
/// replaced with [powerSystems]: a list of structured [PowerSystem] cards.
/// A world may declare zero or more systems, so authors can model anything
/// from a fully mundane setting to layered combos like
/// "System overlay + classical magic + monsters".
///
/// Schema note (2026-05):
///   - Removed `coverPrompt` (image-gen feature deferred).
///   - Converted `tones: List<String>` → `tone: String` (single narrative
///     wording style; multi-tone selection never reached the engine, only
///     `tones[0]` was ever used).
///   - Reads of older docs transparently downgrade `tones[0]` → `tone` and
///     drop `coverPrompt`.
class WorldDraft {
  final String title;
  final String tagline;
  final String synopsis;
  final List<String> categories;
  final List<String> detailTags;

  final String era;
  final String techLevel; // WorldTechLevel.name
  final List<PowerSystem> powerSystems;
  final String tone;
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

  /// Concrete powers/traits the protagonist starts with. Sent to the Story
  /// Engine every turn as canon character state (NOT clipped lore). Replaces
  /// the previous freeform `abilities: String` field, which was buried in
  /// the lore digest and easily truncated.
  final List<PlayerGrant> playerGrants;

  final String goals;

  const WorldDraft({
    required this.title,
    required this.tagline,
    required this.synopsis,
    required this.categories,
    required this.detailTags,
    required this.era,
    required this.techLevel,
    required this.powerSystems,
    required this.tone,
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
    required this.playerGrants,
    required this.goals,
  });

  factory WorldDraft.empty() => WorldDraft(
        title: 'Untitled world',
        tagline: '',
        synopsis: '',
        categories: ['Fantasy'],
        detailTags: const [],
        era: '',
        techLevel: WorldTechLevel.medieval.name,
        powerSystems: const <PowerSystem>[],
        tone: 'Mysterious',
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
        playerGrants: const <PlayerGrant>[],
        goals: '',
      );

  factory WorldDraft.fromMap(Map<String, dynamic>? map) {
    if (map == null || map.isEmpty) return WorldDraft.empty();
    List<String> listOf(String key) =>
        (map[key] as List?)?.cast<String>() ?? const <String>[];

    final powerSystems = _readPowerSystems(map);
    final playerGrants = _readPlayerGrants(map);

    // Tone read-time compat: prefer new `tone:String`, fall back to legacy
    // `tones:List<String>` first item, then to default.
    String resolvedTone = (map['tone'] as String?) ?? '';
    if (resolvedTone.trim().isEmpty) {
      final legacyTones = (map['tones'] as List?)?.cast<String>();
      if (legacyTones != null && legacyTones.isNotEmpty) {
        resolvedTone = legacyTones.first;
      }
    }
    if (resolvedTone.trim().isEmpty) {
      resolvedTone = 'Mysterious';
    }

    return WorldDraft(
      title: (map['title'] as String?) ?? 'Untitled world',
      tagline: (map['tagline'] as String?) ?? '',
      synopsis: (map['synopsis'] as String?) ?? '',
      categories: listOf('categories').isEmpty ? ['Fantasy'] : listOf('categories'),
      detailTags: listOf('detailTags'),
      era: (map['era'] as String?) ?? '',
      techLevel:
          (map['techLevel'] as String?) ?? WorldTechLevel.medieval.name,
      powerSystems: powerSystems,
      tone: resolvedTone,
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
      playerGrants: playerGrants,
      goals: (map['goals'] as String?) ?? '',
    );
  }

  /// Reads `playerGrants` from a stored draft. Returns an empty list when
  /// the field is missing (older drafts predate this schema). Old drafts
  /// that used the deprecated `abilities: String` field are NOT auto-ported
  /// — the author must re-enter their grants in the new structured UI.
  static List<PlayerGrant> _readPlayerGrants(Map<String, dynamic> map) {
    final raw = map['playerGrants'];
    if (raw is List) {
      final out = <PlayerGrant>[];
      for (final entry in raw) {
        if (entry is Map) {
          out.add(PlayerGrant.fromMap(entry.cast<String, dynamic>()));
        }
      }
      debugPrint(
        '[WorldDraft.fromMap] hydrated ${out.length} player grant(s)',
      );
      return out;
    }
    final legacyAbilities = (map['abilities'] as String?) ?? '';
    if (legacyAbilities.trim().isNotEmpty) {
      debugPrint(
        '[WorldDraft.fromMap] legacy "abilities" text present '
        '(len=${legacyAbilities.length}) but not auto-ported. '
        'Author must re-enter as a Player Grant.',
      );
    }
    return const <PlayerGrant>[];
  }

  /// Reads `powerSystems` from the draft map, falling back to the legacy
  /// `magicPreset` + `magicCustom` pair if present. The backcompat conversion
  /// keeps existing user drafts working without a data migration; the next
  /// autosave will rewrite them in the new shape.
  static List<PowerSystem> _readPowerSystems(Map<String, dynamic> map) {
    final raw = map['powerSystems'];
    if (raw is List) {
      final out = <PowerSystem>[];
      for (final entry in raw) {
        if (entry is Map) {
          out.add(PowerSystem.fromMap(entry.cast<String, dynamic>()));
        }
      }
      debugPrint(
        '[WorldDraft.fromMap] hydrated ${out.length} power system(s) from new shape',
      );
      return out;
    }

    final legacyPreset = (map['magicPreset'] as String?) ?? '';
    final legacyCustom = (map['magicCustom'] as String?) ?? '';
    if (legacyPreset.isEmpty && legacyCustom.isEmpty) {
      return const <PowerSystem>[];
    }
    final converted = _convertLegacyMagic(legacyPreset, legacyCustom);
    debugPrint(
      '[WorldDraft.fromMap] converted legacy magic '
      '(preset="$legacyPreset", customLen=${legacyCustom.length}) → '
      '${converted.length} power system(s)',
    );
    return converted;
  }

  /// Best-effort mapping from the old 5-value dropdown into a single
  /// [PowerSystem] entry. Keeps content fidelity for previously-saved drafts.
  static List<PowerSystem> _convertLegacyMagic(String preset, String custom) {
    switch (preset) {
      case '':
      case 'none':
        return const <PowerSystem>[];
      case 'rare':
        return <PowerSystem>[
          const PowerSystem(
            name: 'Magic',
            template: 'classical-magic',
            prevalence: 'rare',
            sources: <String>['learned'],
            rules:
                'Costs: Hard to find a teacher; raw use draws attention.\n\n'
                'Magic exists but is rare and viewed with suspicion. Most ordinary '
                'people will never meet a practitioner; those who do remember it.',
          ),
        ];
      case 'common':
        return <PowerSystem>[
          const PowerSystem(
            name: 'Magic',
            template: 'classical-magic',
            prevalence: 'common',
            sources: <String>['learned', 'innate'],
            rules:
                'Costs: Casting fatigue, material components for stronger effects.\n\n'
                'Magic is a known, taught discipline. Common folk see it often '
                'enough that they have opinions about it.',
          ),
        ];
      case 'wild':
        return <PowerSystem>[
          const PowerSystem(
            name: 'Wild magic',
            template: 'wild-magic',
            prevalence: 'common',
            sources: <String>['innate', 'random'],
            rules:
                'Costs: Unpredictable backlash; the world pushes back.\n\n'
                'Soft, atmospheric magic. Outcomes obey mood and story-logic '
                'more than rules; attempts to systematise it tend to break it.',
          ),
        ];
      case 'custom':
      default:
        final text = custom.trim();
        return <PowerSystem>[
          PowerSystem(
            name: text.isEmpty ? 'Power' : 'Power',
            template: 'custom',
            prevalence: 'rare',
            sources: const <String>[],
            rules: text,
          ),
        ];
    }
  }

  Map<String, dynamic> toMap() => {
        'title': title,
        'tagline': tagline,
        'synopsis': synopsis,
        'categories': categories,
        'detailTags': detailTags,
        'era': era,
        'techLevel': techLevel,
        'powerSystems': powerSystems.map((p) => p.toMap()).toList(),
        'tone': tone,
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
        'playerGrants': playerGrants.map((g) => g.toMap()).toList(),
        'goals': goals,
      };

  WorldDraft copyWith({
    String? title,
    String? tagline,
    String? synopsis,
    List<String>? categories,
    List<String>? detailTags,
    String? era,
    String? techLevel,
    List<PowerSystem>? powerSystems,
    String? tone,
    List<String>? themes,
    List<String>? factions,
    String? cosmology,
    String? languagesCultures,
    String? loreCanon,
    String? playerName,
    String? playerArchetype,
    String? playerArchetypeCustom,
    String? backstory,
    String? startingLocation,
    List<String>? startingInventory,
    int? startingHealth,
    List<PlayerGrant>? playerGrants,
    String? goals,
  }) {
    return WorldDraft(
      title: title ?? this.title,
      tagline: tagline ?? this.tagline,
      synopsis: synopsis ?? this.synopsis,
      categories: categories ?? this.categories,
      detailTags: detailTags ?? this.detailTags,
      era: era ?? this.era,
      techLevel: techLevel ?? this.techLevel,
      powerSystems: powerSystems ?? this.powerSystems,
      tone: tone ?? this.tone,
      themes: themes ?? this.themes,
      factions: factions ?? this.factions,
      cosmology: cosmology ?? this.cosmology,
      languagesCultures: languagesCultures ?? this.languagesCultures,
      loreCanon: loreCanon ?? this.loreCanon,
      playerName: playerName ?? this.playerName,
      playerArchetype: playerArchetype ?? this.playerArchetype,
      playerArchetypeCustom:
          playerArchetypeCustom ?? this.playerArchetypeCustom,
      backstory: backstory ?? this.backstory,
      startingLocation: startingLocation ?? this.startingLocation,
      startingInventory: startingInventory ?? this.startingInventory,
      startingHealth: startingHealth ?? this.startingHealth,
      playerGrants: playerGrants ?? this.playerGrants,
      goals: goals ?? this.goals,
    );
  }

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
    if (goals.trim().isNotEmpty) {
      overview.writeln('\nPlayer goals hint: ${goals.trim()}');
    }
    final desc = StringBuffer();
    desc.writeln('You are $playerName ($effectiveArchetypeLabel).');
    if (backstory.trim().isNotEmpty) {
      desc.writeln(backstory.trim());
    }

    debugPrint(
      '[WorldDraft.toWorldVersion] $worldId/$versionId '
      'powerSystems=${powerSystems.length} playerGrants=${playerGrants.length} '
      'era="${era.trim()}" tech=$techLevel tone="$tone"',
    );

    return WorldVersion(
      worldId: worldId,
      versionId: versionId,
      genre: WorldGenreMapper.fromCategories(categories),
      tone: WorldToneMapper.fromTone(tone),
      themes: List<String>.from(themes),
      timePeriod: era.trim().isEmpty ? 'Unspecified era' : era.trim(),
      powerSystems: List<PowerSystem>.from(powerSystems),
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
      playerGrants: List<PlayerGrant>.from(playerGrants),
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
  /// Maps a single tone label to a [WorldTone] enum. Unknown labels fall
  /// back to [WorldTone.balanced].
  static WorldTone fromTone(String pick) {
    final key = pick.trim().toLowerCase();
    if (key.isEmpty) return WorldTone.balanced;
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
