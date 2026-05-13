import 'dart:async';

import 'package:firebase_auth/firebase_auth.dart';
import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../data/tag_catalog.dart';
import '../models/world.dart';
import '../models/world_draft.dart';
import '../services/world_service.dart';

const _toneOptions = [
  'Dark',
  'Whimsical',
  'Grim',
  'Heroic',
  'Tragic',
  'Comedic',
  'Romantic',
  'Mysterious',
];

const _themeOptions = [
  'Survival',
  'Exploration',
  'Mystery',
  'War',
  'Romance',
  'Political',
  'Horror',
  'Discovery',
];

const _magicPresets = ['none', 'rare', 'common', 'wild', 'custom'];

const _playerArchetypes = [
  'warrior',
  'scholar',
  'rogue',
  'drifter',
  'chosen',
  'custom',
];

/// PRD §8 — form-based world authoring. Draft autosaves; **Publish** snapshots
/// a new `versions/{versionId}`.
class WorldBuilderScreen extends StatefulWidget {
  const WorldBuilderScreen({super.key, required this.worldId});

  final String worldId;

  @override
  State<WorldBuilderScreen> createState() => _WorldBuilderScreenState();
}

class _WorldBuilderScreenState extends State<WorldBuilderScreen>
    with SingleTickerProviderStateMixin {
  late final TabController _tabs;

  final _title = TextEditingController();
  final _tagline = TextEditingController();
  final _synopsis = TextEditingController();
  final _coverPrompt = TextEditingController();
  final _era = TextEditingController();
  final _magicCustom = TextEditingController();
  final _cosmology = TextEditingController();
  final _languagesCultures = TextEditingController();
  final _loreCanon = TextEditingController();
  final _playerName = TextEditingController();
  final _archetypeCustom = TextEditingController();
  final _backstory = TextEditingController();
  final _startingLocation = TextEditingController();
  final _inventoryText = TextEditingController();
  final _abilities = TextEditingController();
  final _goals = TextEditingController();
  final _factionInput = TextEditingController();
  final _detailTagInput = TextEditingController();

  String _techLevel = WorldTechLevel.medieval.name;
  String _magicPreset = 'none';
  String _playerArchetype = 'drifter';
  List<String> _categories = ['Fantasy'];
  List<String> _tones = ['Mysterious'];
  List<String> _themes = ['Exploration'];
  List<String> _factions = [];
  List<String> _detailTags = [];
  int _startingHealth = 100;
  WorldVisibility _visibility = WorldVisibility.private;

  bool _loaded = false;
  bool _dirty = false;
  Timer? _debounce;
  bool _publishing = false;

  @override
  void initState() {
    super.initState();
    _tabs = TabController(length: 3, vsync: this);
    _attachDirtyListeners();
    _load();
  }

  void _attachDirtyListeners() {
    void mark() {
      if (_loaded) setState(() => _dirty = true);
      _scheduleSave();
    }

    for (final c in [
      _title,
      _tagline,
      _synopsis,
      _coverPrompt,
      _era,
      _magicCustom,
      _cosmology,
      _languagesCultures,
      _loreCanon,
      _playerName,
      _archetypeCustom,
      _backstory,
      _startingLocation,
      _inventoryText,
      _abilities,
      _goals,
    ]) {
      c.addListener(mark);
    }
  }

  @override
  void dispose() {
    _debounce?.cancel();
    if (_dirty && _loaded) {
      unawaited(_saveNow());
    }
    _tabs.dispose();
    for (final c in [
      _title,
      _tagline,
      _synopsis,
      _coverPrompt,
      _era,
      _magicCustom,
      _cosmology,
      _languagesCultures,
      _loreCanon,
      _playerName,
      _archetypeCustom,
      _backstory,
      _startingLocation,
      _inventoryText,
      _abilities,
      _goals,
      _factionInput,
      _detailTagInput,
    ]) {
      c.dispose();
    }
    super.dispose();
  }

  Future<void> _load() async {
    final worlds = context.read<WorldService>();
    final user = FirebaseAuth.instance.currentUser;
    final w = await worlds.getWorld(widget.worldId);
    if (!mounted) return;
    if (w == null || user == null || w.authorUid != user.uid) {
      Navigator.of(context).pop();
      return;
    }

    final d = WorldDraft.fromMap(w.draftMap);
    _title.text = d.title;
    _tagline.text = d.tagline;
    _synopsis.text = d.synopsis;
    _coverPrompt.text = d.coverPrompt;
    _era.text = d.era;
    _techLevel = d.techLevel;
    _magicPreset = d.magicPreset;
    _magicCustom.text = d.magicCustom;
    _categories = List<String>.from(d.categories);
    _tones = List<String>.from(d.tones);
    _themes = List<String>.from(d.themes);
    _factions = List<String>.from(d.factions);
    _cosmology.text = d.cosmology;
    _languagesCultures.text = d.languagesCultures;
    _loreCanon.text = d.loreCanon;
    _playerName.text = d.playerName;
    _playerArchetype = d.playerArchetype;
    _archetypeCustom.text = d.playerArchetypeCustom;
    _backstory.text = d.backstory;
    _startingLocation.text = d.startingLocation;
    _inventoryText.text = d.startingInventory.join('\n');
    _startingHealth = d.startingHealth;
    _abilities.text = d.abilities;
    _goals.text = d.goals;
    _detailTags = List<String>.from(d.detailTags);
    _visibility = w.visibility;

    setState(() {
      _loaded = true;
      _dirty = false;
    });
  }

  WorldDraft _draftFromForm() {
    final invLines = _inventoryText.text
        .split(RegExp(r'[\n,]'))
        .map((s) => s.trim())
        .where((s) => s.isNotEmpty)
        .toList();
    return WorldDraft(
      title: _title.text,
      tagline: _tagline.text,
      synopsis: _synopsis.text,
      coverPrompt: _coverPrompt.text,
      categories: _categories.isEmpty ? ['Fantasy'] : List<String>.from(_categories),
      detailTags: List<String>.from(_detailTags),
      era: _era.text,
      techLevel: _techLevel,
      magicPreset: _magicPreset,
      magicCustom: _magicCustom.text,
      tones: List<String>.from(_tones),
      themes: List<String>.from(_themes),
      factions: List<String>.from(_factions),
      cosmology: _cosmology.text,
      languagesCultures: _languagesCultures.text,
      loreCanon: _loreCanon.text,
      playerName: _playerName.text,
      playerArchetype: _playerArchetype,
      playerArchetypeCustom: _archetypeCustom.text,
      backstory: _backstory.text,
      startingLocation: _startingLocation.text,
      startingInventory: invLines,
      startingHealth: _startingHealth,
      abilities: _abilities.text,
      goals: _goals.text,
    );
  }

  void _scheduleSave() {
    if (!_loaded) return;
    _debounce?.cancel();
    _debounce = Timer(const Duration(milliseconds: 800), () {
      if (mounted) unawaited(_saveNow());
    });
  }

  Future<void> _saveNow() async {
    if (!_loaded) return;
    final worlds = context.read<WorldService>();
    try {
      await worlds.saveDraft(
        worldId: widget.worldId,
        draft: _draftFromForm(),
        visibility: _visibility,
      );
      debugPrint('[WorldBuilder] Saved ${widget.worldId}');
      if (mounted) setState(() => _dirty = false);
    } catch (e) {
      debugPrint('[WorldBuilder] save failed: $e');
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(content: Text('Could not save: $e')),
        );
      }
    }
  }

  Future<void> _publish() async {
    final user = FirebaseAuth.instance.currentUser;
    if (user == null) return;

    if (_visibility == WorldVisibility.public ||
        _visibility == WorldVisibility.unlisted) {
      if (!user.emailVerified) {
        ScaffoldMessenger.of(context).showSnackBar(
          const SnackBar(
            content: Text(
              'Verify your email before publishing as public or unlisted.',
            ),
          ),
        );
        return;
      }
    }

    if (_loreCanon.text.trim().isEmpty) {
      final ok = await showDialog<bool>(
        context: context,
        builder: (ctx) => AlertDialog(
          title: const Text('Lore is empty'),
          content: const Text(
            'Publishing without lore canon may produce weaker sessions. Continue?',
          ),
          actions: [
            TextButton(
              onPressed: () => Navigator.pop(ctx, false),
              child: const Text('Cancel'),
            ),
            FilledButton(
              onPressed: () => Navigator.pop(ctx, true),
              child: const Text('Publish anyway'),
            ),
          ],
        ),
      );
      if (ok != true || !mounted) return;
    }

    setState(() => _publishing = true);
    await _saveNow();
    if (!mounted) return;
    try {
      await context.read<WorldService>().publishWorld(
            worldId: widget.worldId,
            authorUid: user.uid,
          );
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('Published new version.')),
      );
    } catch (e) {
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(content: Text('Publish failed: $e')),
      );
    } finally {
      if (mounted) setState(() => _publishing = false);
    }
  }

  void _setVisibility(WorldVisibility v) {
    setState(() {
      _visibility = v;
      _dirty = true;
    });
    _scheduleSave();
  }

  @override
  Widget build(BuildContext context) {
    if (!_loaded) {
      return const Scaffold(
        body: Center(child: CircularProgressIndicator()),
      );
    }

    return Scaffold(
      appBar: AppBar(
        title: const Text('World builder'),
        bottom: TabBar(
          controller: _tabs,
          tabs: const [
            Tab(text: 'Identity'),
            Tab(text: 'Setting'),
            Tab(text: 'Player'),
          ],
        ),
        actions: [
          if (_dirty)
            const Padding(
              padding: EdgeInsets.all(16),
              child: SizedBox(
                width: 16,
                height: 16,
                child: CircularProgressIndicator(strokeWidth: 2),
              ),
            ),
          Padding(
            padding: const EdgeInsets.only(right: 8),
            child: FilledButton(
              onPressed: _publishing ? null : _publish,
              child: _publishing
                  ? const SizedBox(
                      width: 18,
                      height: 18,
                      child: CircularProgressIndicator(strokeWidth: 2),
                    )
                  : const Text('Publish'),
            ),
          ),
        ],
      ),
      body: Column(
        children: [
          Material(
            color: Theme.of(context).colorScheme.surfaceContainerHighest,
            child: Padding(
              padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 8),
              child: Row(
                children: [
                  Text('Visibility', style: Theme.of(context).textTheme.labelLarge),
                  const SizedBox(width: 12),
                  SegmentedButton<WorldVisibility>(
                    segments: const [
                      ButtonSegment(
                        value: WorldVisibility.private,
                        label: Text('Private'),
                      ),
                      ButtonSegment(
                        value: WorldVisibility.unlisted,
                        label: Text('Unlisted'),
                      ),
                      ButtonSegment(
                        value: WorldVisibility.public,
                        label: Text('Public'),
                      ),
                    ],
                    selected: {_visibility},
                    onSelectionChanged: (s) {
                      if (s.isEmpty) return;
                      _setVisibility(s.first);
                    },
                  ),
                ],
              ),
            ),
          ),
          Expanded(
            child: TabBarView(
              controller: _tabs,
              children: [
                _identityTab(),
                _settingTab(),
                _playerTab(),
              ],
            ),
          ),
        ],
      ),
    );
  }

  Widget _identityTab() {
    return ListView(
      padding: const EdgeInsets.all(16),
      children: [
        TextField(
          controller: _title,
          decoration: const InputDecoration(labelText: 'Title'),
        ),
        const SizedBox(height: 12),
        TextField(
          controller: _tagline,
          decoration: const InputDecoration(labelText: 'Tagline (one line)'),
        ),
        const SizedBox(height: 12),
        TextField(
          controller: _synopsis,
          decoration: const InputDecoration(labelText: 'Synopsis'),
          minLines: 3,
          maxLines: 8,
        ),
        const SizedBox(height: 12),
        TextField(
          controller: _coverPrompt,
          decoration: const InputDecoration(
            labelText: 'Cover prompt (for future image gen)',
          ),
          minLines: 2,
          maxLines: 4,
        ),
        const SizedBox(height: 16),
        Text('Categories (pick ≥1)', style: Theme.of(context).textTheme.titleSmall),
        const SizedBox(height: 8),
        Wrap(
          spacing: 8,
          runSpacing: 8,
          children: [
            for (final c in kTagCatalogCategories)
              FilterChip(
                label: Text(c),
                selected: _categories.contains(c),
                onSelected: (v) {
                  setState(() {
                    if (v) {
                      if (!_categories.contains(c)) _categories = [..._categories, c];
                    } else {
                      if (_categories.length <= 1) return;
                      _categories = _categories.where((x) => x != c).toList();
                    }
                    _dirty = true;
                  });
                  _scheduleSave();
                },
              ),
          ],
        ),
        const SizedBox(height: 16),
        Text('Detail tags (max 10)', style: Theme.of(context).textTheme.titleSmall),
        Row(
          children: [
            Expanded(
              child: TextField(
                controller: _detailTagInput,
                decoration: const InputDecoration(
                  hintText: 'Add tag, press Enter',
                ),
                onSubmitted: (v) {
                  final t = v.trim();
                  if (t.isEmpty) return;
                  setState(() {
                    final next = WorldDraft.normalizeDetailTags([..._detailTags, t]);
                    _detailTags = next;
                    _detailTagInput.clear();
                    _dirty = true;
                  });
                  _scheduleSave();
                },
              ),
            ),
          ],
        ),
        const SizedBox(height: 8),
        Wrap(
          spacing: 6,
          children: [
            for (final t in _detailTags)
              InputChip(
                label: Text('#$t'),
                onDeleted: () {
                  setState(() {
                    _detailTags = _detailTags.where((x) => x != t).toList();
                    _dirty = true;
                  });
                  _scheduleSave();
                },
              ),
          ],
        ),
      ],
    );
  }

  Widget _settingTab() {
    return ListView(
      padding: const EdgeInsets.all(16),
      children: [
        TextField(
          controller: _era,
          decoration: const InputDecoration(
            labelText: 'Era / time period',
            hintText: 'e.g. Late medieval cyberpunk fusion',
          ),
        ),
        const SizedBox(height: 12),
        DropdownButtonFormField<String>(
          value: _techLevel,
          decoration: const InputDecoration(labelText: 'Technology level'),
          items: [
            for (final t in WorldTechLevel.values)
              DropdownMenuItem(
                value: t.name,
                child: Text(worldTechLevelLabelFromName(t.name)),
              ),
          ],
          onChanged: (v) {
            if (v == null) return;
            setState(() {
              _techLevel = v;
              _dirty = true;
            });
            _scheduleSave();
          },
        ),
        const SizedBox(height: 12),
        Text('Magic', style: Theme.of(context).textTheme.titleSmall),
        DropdownButtonFormField<String>(
          value: _magicPreset,
          items: [
            for (final m in _magicPresets)
              DropdownMenuItem(value: m, child: Text(m)),
          ],
          onChanged: (v) {
            if (v == null) return;
            setState(() {
              _magicPreset = v;
              _dirty = true;
            });
            _scheduleSave();
          },
        ),
        if (_magicPreset == 'custom') ...[
          const SizedBox(height: 8),
          TextField(
            controller: _magicCustom,
            decoration: const InputDecoration(labelText: 'Custom magic'),
            minLines: 1,
            maxLines: 3,
          ),
        ],
        const SizedBox(height: 16),
        Text('Tone', style: Theme.of(context).textTheme.titleSmall),
        Wrap(
          spacing: 8,
          runSpacing: 8,
          children: [
            for (final t in _toneOptions)
              FilterChip(
                label: Text(t),
                selected: _tones.contains(t),
                onSelected: (v) {
                  setState(() {
                    if (v) {
                      if (!_tones.contains(t)) _tones = [..._tones, t];
                    } else {
                      if (_tones.length <= 1) return;
                      _tones = _tones.where((x) => x != t).toList();
                    }
                    _dirty = true;
                  });
                  _scheduleSave();
                },
              ),
          ],
        ),
        const SizedBox(height: 16),
        Text('Themes', style: Theme.of(context).textTheme.titleSmall),
        Wrap(
          spacing: 8,
          runSpacing: 8,
          children: [
            for (final t in _themeOptions)
              FilterChip(
                label: Text(t),
                selected: _themes.contains(t),
                onSelected: (v) {
                  setState(() {
                    if (v) {
                      if (!_themes.contains(t)) _themes = [..._themes, t];
                    } else {
                      if (_themes.length <= 1) return;
                      _themes = _themes.where((x) => x != t).toList();
                    }
                    _dirty = true;
                  });
                  _scheduleSave();
                },
              ),
          ],
        ),
        const SizedBox(height: 16),
        Text('Factions', style: Theme.of(context).textTheme.titleSmall),
        Row(
          children: [
            Expanded(
              child: TextField(
                controller: _factionInput,
                decoration: const InputDecoration(hintText: 'Faction name'),
              ),
            ),
            IconButton(
              icon: const Icon(Icons.add),
              onPressed: () {
                final v = _factionInput.text.trim();
                if (v.isEmpty) return;
                setState(() {
                  _factions = [..._factions, v];
                  _factionInput.clear();
                  _dirty = true;
                });
                _scheduleSave();
              },
            ),
          ],
        ),
        for (final f in _factions)
          ListTile(
            dense: true,
            title: Text(f),
            trailing: IconButton(
              icon: const Icon(Icons.close),
              onPressed: () {
                setState(() {
                  _factions = _factions.where((x) => x != f).toList();
                  _dirty = true;
                });
                _scheduleSave();
              },
            ),
          ),
        const SizedBox(height: 12),
        TextField(
          controller: _cosmology,
          decoration: const InputDecoration(labelText: 'Cosmology (optional)'),
          minLines: 2,
          maxLines: 5,
        ),
        const SizedBox(height: 12),
        TextField(
          controller: _languagesCultures,
          decoration: const InputDecoration(
            labelText: 'Languages & cultures (optional)',
          ),
          minLines: 2,
          maxLines: 5,
        ),
        const SizedBox(height: 12),
        TextField(
          controller: _loreCanon,
          decoration: const InputDecoration(
            labelText: 'Lore canon (fed to Story Engine as world truth)',
          ),
          minLines: 4,
          maxLines: 16,
        ),
      ],
    );
  }

  Widget _playerTab() {
    return ListView(
      padding: const EdgeInsets.all(16),
      children: [
        TextField(
          controller: _playerName,
          decoration: const InputDecoration(labelText: 'Default player name'),
        ),
        const SizedBox(height: 12),
        Text('Archetype', style: Theme.of(context).textTheme.titleSmall),
        DropdownButtonFormField<String>(
          value: _playerArchetype,
          items: [
            for (final a in _playerArchetypes)
              DropdownMenuItem(value: a, child: Text(a)),
          ],
          onChanged: (v) {
            if (v == null) return;
            setState(() {
              _playerArchetype = v;
              _dirty = true;
            });
            _scheduleSave();
          },
        ),
        if (_playerArchetype == 'custom') ...[
          const SizedBox(height: 8),
          TextField(
            controller: _archetypeCustom,
            decoration: const InputDecoration(labelText: 'Custom archetype'),
          ),
        ],
        const SizedBox(height: 12),
        TextField(
          controller: _backstory,
          decoration: const InputDecoration(labelText: 'Backstory'),
          minLines: 3,
          maxLines: 10,
        ),
        const SizedBox(height: 12),
        TextField(
          controller: _startingLocation,
          decoration: const InputDecoration(labelText: 'Starting location'),
        ),
        const SizedBox(height: 12),
        TextField(
          controller: _inventoryText,
          decoration: const InputDecoration(
            labelText: 'Starting inventory (one item per line or comma-separated)',
          ),
          minLines: 3,
          maxLines: 8,
        ),
        const SizedBox(height: 12),
        Text('Starting health: $_startingHealth'),
        Slider(
          value: _startingHealth.toDouble(),
          min: 1,
          max: 100,
          divisions: 99,
          label: '$_startingHealth',
          onChanged: (v) {
            setState(() {
              _startingHealth = v.round();
              _dirty = true;
            });
            _scheduleSave();
          },
        ),
        const SizedBox(height: 12),
        TextField(
          controller: _abilities,
          decoration: const InputDecoration(labelText: 'Abilities (optional)'),
        ),
        const SizedBox(height: 12),
        TextField(
          controller: _goals,
          decoration: const InputDecoration(labelText: 'Goals hint (optional)'),
        ),
      ],
    );
  }
}
