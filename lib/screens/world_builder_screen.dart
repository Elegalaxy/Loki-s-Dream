import 'dart:async';

import 'package:firebase_auth/firebase_auth.dart';
import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../data/power_system_templates.dart';
import '../models/player_grant.dart';
import '../models/power_system.dart';
import '../models/world.dart';
import '../models/world_draft.dart';
import '../providers/session_provider.dart';
import '../services/config_service.dart';
import '../services/llm_prefs_store.dart';
import '../services/synopsis_service.dart';
import '../services/user_service.dart';
import '../services/world_service.dart';

/// PRD §8 — form-based world authoring. Draft autosaves; **Publish** snapshots
/// a new `versions/{versionId}`.
///
/// [worldId] is `null` in **creation mode**: the form opens with empty defaults
/// and no Firestore doc exists yet. The user must tap **Create draft** in the
/// AppBar (or **Publish**, which auto-creates first) to persist anything;
/// backing out before that discards the form entirely.
class WorldBuilderScreen extends StatefulWidget {
  const WorldBuilderScreen({super.key, this.worldId});

  final String? worldId;

  @override
  State<WorldBuilderScreen> createState() => _WorldBuilderScreenState();
}

class _WorldBuilderScreenState extends State<WorldBuilderScreen>
    with SingleTickerProviderStateMixin {
  late final TabController _tabs;

  final _title = TextEditingController();
  final _tagline = TextEditingController();
  final _synopsis = TextEditingController();
  final _era = TextEditingController();
  final _cosmology = TextEditingController();
  final _languagesCultures = TextEditingController();
  final _loreCanon = TextEditingController();
  final _playerName = TextEditingController();
  final _archetypeCustom = TextEditingController();
  final _backstory = TextEditingController();
  final _startingLocation = TextEditingController();
  final _inventoryText = TextEditingController();
  final _goals = TextEditingController();
  final _factionInput = TextEditingController();
  final _detailTagInput = TextEditingController();
  final _powerName = TextEditingController();
  final _powerRules = TextEditingController();
  final _grantName = TextEditingController();
  final _grantDescription = TextEditingController();
  final _grantTier = TextEditingController();
  final _grantLimits = TextEditingController();

  String _techLevel = WorldTechLevel.medieval.name;
  String _playerArchetype = 'drifter';
  String _powerTemplate = 'custom';
  String _powerPrevalence = 'rare';
  List<String> _categories = ['Fantasy'];
  String _tone = 'Mysterious';
  List<String> _themes = ['Exploration'];
  List<String> _factions = [];
  List<String> _detailTags = [];
  List<String> _powerSources = [];
  List<PowerSystem> _powerSystems = [];
  int? _editingPowerSystemIndex;
  List<PlayerGrant> _playerGrants = [];
  int? _editingPlayerGrantIndex;
  String _grantLinkedPowerSystem = '';
  int _startingHealth = 100;
  WorldVisibility _visibility = WorldVisibility.private;

  bool _loaded = false;
  bool _dirty = false;
  Timer? _debounce;
  bool _publishing = false;
  bool _creating = false;

  /// Mutable: starts as `widget.worldId`, becomes the freshly-minted id
  /// after the user taps "Create draft" (or "Publish" while in creation mode).
  String? _worldId;

  bool get _isCreationMode => _worldId == null;

  @override
  void initState() {
    super.initState();
    _tabs = TabController(length: 3, vsync: this);
    _worldId = widget.worldId;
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
      _era,
      _cosmology,
      _languagesCultures,
      _loreCanon,
      _playerName,
      _archetypeCustom,
      _backstory,
      _startingLocation,
      _inventoryText,
      _goals,
    ]) {
      c.addListener(mark);
    }
  }

  @override
  void dispose() {
    _debounce?.cancel();
    // Only flush pending autosaves when a Firestore doc actually exists.
    // In creation mode, backing out discards everything.
    if (_dirty && _loaded && !_isCreationMode) {
      unawaited(_saveNow());
    }
    _tabs.dispose();
    for (final c in [
      _title,
      _tagline,
      _synopsis,
      _era,
      _cosmology,
      _languagesCultures,
      _loreCanon,
      _playerName,
      _archetypeCustom,
      _backstory,
      _startingLocation,
      _inventoryText,
      _goals,
      _factionInput,
      _detailTagInput,
      _powerName,
      _powerRules,
      _grantName,
      _grantDescription,
      _grantTier,
      _grantLimits,
    ]) {
      c.dispose();
    }
    super.dispose();
  }

  Future<void> _load() async {
    // Creation mode: no Firestore doc yet. Seed the form with empty defaults
    // and skip the ownership check entirely.
    if (_isCreationMode) {
      debugPrint('[WorldBuilder] _load creation mode (no worldId yet)');
      final d = WorldDraft.empty();
      _applyDraftToForm(d, visibility: WorldVisibility.private);
      setState(() {
        _loaded = true;
        _dirty = false;
      });
      return;
    }

    final worlds = context.read<WorldService>();
    final user = FirebaseAuth.instance.currentUser;
    final w = await worlds.getWorld(_worldId!);
    if (!mounted) return;
    if (w == null || user == null || w.authorUid != user.uid) {
      Navigator.of(context).pop();
      return;
    }

    _applyDraftToForm(WorldDraft.fromMap(w.draftMap), visibility: w.visibility);

    setState(() {
      _loaded = true;
      _dirty = false;
    });
  }

  /// Hydrates every form field from [d] and [visibility]. Used by both
  /// edit-mode load (from Firestore) and creation-mode init (empty defaults).
  void _applyDraftToForm(WorldDraft d, {required WorldVisibility visibility}) {
    _title.text = d.title;
    _tagline.text = d.tagline;
    _synopsis.text = d.synopsis;
    _era.text = d.era;
    _techLevel = d.techLevel;
    _powerSystems = List<PowerSystem>.from(d.powerSystems);
    _categories = List<String>.from(d.categories);
    _tone = d.tone;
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
    _playerGrants = List<PlayerGrant>.from(d.playerGrants);
    _goals.text = d.goals;
    _detailTags = List<String>.from(d.detailTags);
    _visibility = visibility;
    _editingPowerSystemIndex = null;
    _powerTemplate = 'custom';
    _powerPrevalence = 'rare';
    _powerSources = [];
    _powerName.clear();
    _powerRules.clear();
    _editingPlayerGrantIndex = null;
    _grantLinkedPowerSystem = '';
    _grantName.clear();
    _grantDescription.clear();
    _grantTier.clear();
    _grantLimits.clear();
    debugPrint(
      '[WorldBuilder] _applyDraftToForm grants=${_playerGrants.length} '
      'powerSystems=${_powerSystems.length}',
    );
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
      categories: _categories.isEmpty ? ['Fantasy'] : List<String>.from(_categories),
      detailTags: List<String>.from(_detailTags),
      era: _era.text,
      techLevel: _techLevel,
      powerSystems: List<PowerSystem>.from(_powerSystems),
      tone: _tone,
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
      playerGrants: List<PlayerGrant>.from(_playerGrants),
      goals: _goals.text,
    );
  }

  void _scheduleSave() {
    if (!_loaded) return;
    // Creation mode: no Firestore doc to save into yet. The user must tap
    // "Create draft" first; until then, edits stay in memory only.
    if (_isCreationMode) return;
    _debounce?.cancel();
    _debounce = Timer(const Duration(milliseconds: 800), () {
      if (mounted) unawaited(_saveNow());
    });
  }

  Future<void> _saveNow() async {
    if (!_loaded) return;
    final id = _worldId;
    if (id == null) return;
    final worlds = context.read<WorldService>();
    try {
      await worlds.saveDraft(
        worldId: id,
        draft: _draftFromForm(),
        visibility: _visibility,
      );
      debugPrint('[WorldBuilder] Saved $id');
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

  /// Explicit "Create draft" action used in creation mode. Mints the Firestore
  /// world doc, persists the current form contents as its first draft, and
  /// flips the screen out of creation mode so subsequent edits autosave as
  /// usual. Returns `true` on success.
  Future<bool> _createDraft() async {
    if (!_isCreationMode) return true;
    final user = FirebaseAuth.instance.currentUser;
    if (user == null) {
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('Not signed in.')),
      );
      return false;
    }
    debugPrint('[WorldBuilder] _createDraft uid=${user.uid}');
    setState(() => _creating = true);
    try {
      final users = context.read<UserService>();
      final profile = await users.getProfile(user.uid);
      if (!mounted) return false;
      if (profile == null) {
        ScaffoldMessenger.of(context).showSnackBar(
          const SnackBar(content: Text('Complete your profile first.')),
        );
        return false;
      }
      final worlds = context.read<WorldService>();
      final newId = await worlds.createWorld(author: profile);
      debugPrint('[WorldBuilder] createWorld → $newId');
      // Persist whatever the user already typed before they tapped Create.
      await worlds.saveDraft(
        worldId: newId,
        draft: _draftFromForm(),
        visibility: _visibility,
      );
      debugPrint('[WorldBuilder] initial saveDraft committed for $newId');
      if (!mounted) return false;
      setState(() {
        _worldId = newId;
        _dirty = false;
        _creating = false;
      });
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('Draft created.')),
      );
      return true;
    } catch (e) {
      debugPrint('[WorldBuilder] _createDraft failed: $e');
      if (mounted) {
        setState(() => _creating = false);
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(content: Text('Could not create draft: $e')),
        );
      }
      return false;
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

    // Synopsis: only generate if currently empty. Failures don't block publish
    // (per design: publish with whatever is in synopsis, error surfaces in toast).
    if (_synopsis.text.trim().isEmpty) {
      await _tryAutogenerateSynopsis();
      if (!mounted) return;
    }

    // Always show the review-and-confirm dialog so the user can edit the
    // synopsis (auto-generated or hand-typed) before the publish commits.
    final confirmed = await _showPublishReviewDialog();
    if (!mounted || confirmed != true) return;

    setState(() => _publishing = true);
    // If we're still in creation mode, mint the Firestore doc first so the
    // publish path has something to point `currentVersionId` at.
    if (_isCreationMode) {
      final created = await _createDraft();
      if (!created || !mounted) {
        if (mounted) setState(() => _publishing = false);
        return;
      }
    }
    await _saveNow();
    if (!mounted) return;
    final id = _worldId;
    if (id == null) {
      setState(() => _publishing = false);
      return;
    }
    final messenger = ScaffoldMessenger.of(context);
    final navigator = Navigator.of(context);
    try {
      await context.read<WorldService>().publishWorld(
            worldId: id,
            authorUid: user.uid,
          );
      if (!mounted) return;
      messenger.showSnackBar(
        const SnackBar(content: Text('Published new version.')),
      );
      // Return to the main screen (HomeShell). popUntil(isFirst) also
      // handles the case where the builder was opened via WorldDetailScreen
      // so we don't land back in the detail page after publishing.
      debugPrint('[WorldBuilder] publish success -> popUntil(isFirst)');
      navigator.popUntil((route) => route.isFirst);
    } catch (e) {
      if (!mounted) return;
      messenger.showSnackBar(
        SnackBar(content: Text('Publish failed: $e')),
      );
    } finally {
      if (mounted) setState(() => _publishing = false);
    }
  }

  /// Calls the user's chosen LLM backend to generate a 2-4 sentence synopsis
  /// from the current draft. Writes the result into [_synopsis] on success;
  /// on failure logs + surfaces a toast and leaves the field as-is.
  Future<void> _tryAutogenerateSynopsis() async {
    final synopsisService = context.read<SynopsisService>();
    final llmPrefs = context.read<LlmPrefsStore>();
    final session = context.read<SessionProvider>().session;
    final geminiModelId = session?.settings.modelId;

    debugPrint(
      '[WorldBuilder] auto-generating synopsis '
      'provider=${llmPrefs.provider} ollamaModel="${llmPrefs.ollamaModel}" '
      'gemini=$geminiModelId',
    );

    // A small modal so the user knows something is happening; the call can
    // take 2-15s depending on backend.
    final spinner = showDialog<void>(
      context: context,
      barrierDismissible: false,
      builder: (_) => const _GeneratingSynopsisDialog(),
    );

    try {
      final result = await synopsisService.generateSynopsis(
        draft: _draftFromForm(),
        provider: llmPrefs.provider,
        ollamaBaseUrl: llmPrefs.ollamaBaseUrl,
        ollamaModel: llmPrefs.ollamaModel,
        geminiModelId: geminiModelId,
      );
      if (!mounted) return;
      Navigator.of(context, rootNavigator: true).pop();
      _synopsis.text = result;
      setState(() => _dirty = true);
      debugPrint(
        '[WorldBuilder] synopsis generated len=${result.length}: '
        '${result.length > 120 ? '${result.substring(0, 120)}…' : result}',
      );
    } catch (e) {
      debugPrint('[WorldBuilder] synopsis generation failed: $e');
      if (!mounted) return;
      Navigator.of(context, rootNavigator: true).pop();
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(
          content: Text('Could not auto-generate synopsis: $e'),
          duration: const Duration(seconds: 5),
        ),
      );
    } finally {
      // Defensive: if the dialog is somehow still up (e.g. spinner future
      // never resolved), make sure we don't leave it dangling.
      unawaited(spinner);
    }
  }

  /// Shows a dialog where the user can review (and edit) the synopsis before
  /// the publish actually commits. Returns true if the user confirms.
  Future<bool?> _showPublishReviewDialog() async {
    final reviewCtrl = TextEditingController(text: _synopsis.text);
    try {
      return await showDialog<bool>(
        context: context,
        barrierDismissible: false,
        builder: (ctx) {
          return AlertDialog(
            title: const Text('Review & publish'),
            content: SizedBox(
              width: 520,
              child: SingleChildScrollView(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.stretch,
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    Text(
                      'This is what players will see in your world card. '
                      'Edit if you want — your changes will be saved into the draft.',
                      style: Theme.of(ctx).textTheme.bodySmall,
                    ),
                    const SizedBox(height: 12),
                    TextField(
                      controller: reviewCtrl,
                      decoration: const InputDecoration(
                        labelText: 'Synopsis',
                        border: OutlineInputBorder(),
                      ),
                      minLines: 4,
                      maxLines: 10,
                    ),
                    const SizedBox(height: 8),
                    Text(
                      'You can publish even if this is empty.',
                      style: Theme.of(ctx).textTheme.bodySmall,
                    ),
                  ],
                ),
              ),
            ),
            actions: [
              TextButton(
                onPressed: () => Navigator.of(ctx).pop(false),
                child: const Text('Cancel'),
              ),
              FilledButton(
                onPressed: () {
                  final next = reviewCtrl.text;
                  if (next != _synopsis.text) {
                    _synopsis.text = next;
                    setState(() => _dirty = true);
                    debugPrint(
                      '[WorldBuilder] synopsis edited in review dialog len=${next.length}',
                    );
                  }
                  Navigator.of(ctx).pop(true);
                },
                child: const Text('Confirm publish'),
              ),
            ],
          );
        },
      );
    } finally {
      reviewCtrl.dispose();
    }
  }

  void _setVisibility(WorldVisibility v) {
    setState(() {
      _visibility = v;
      _dirty = true;
    });
    _scheduleSave();
  }

  void _addPowerSystemFromComposer() {
    final template = findPowerSystemTemplate(_powerTemplate);
    final base = template?.instantiate() ?? PowerSystem.empty();
    final rules = _powerRules.text.trim().isEmpty ? base.rules : _powerRules.text.trim();
    final entry = PowerSystem(
      name: _powerName.text.trim().isEmpty ? base.name : _powerName.text.trim(),
      template: _powerTemplate,
      prevalence: _powerPrevalence,
      sources: List<String>.from(_powerSources),
      rules: rules,
    );
    if (entry.template == 'none' && entry.name.trim().isEmpty && entry.rules.trim().isEmpty) {
      return;
    }
    final editingIndex = _editingPowerSystemIndex;
    setState(() {
      if (editingIndex != null &&
          editingIndex >= 0 &&
          editingIndex < _powerSystems.length) {
        final next = List<PowerSystem>.from(_powerSystems);
        next[editingIndex] = entry;
        _powerSystems = next;
      } else {
        _powerSystems = [..._powerSystems, entry];
      }
      _dirty = true;
      _editingPowerSystemIndex = null;
      _powerTemplate = 'custom';
      _powerPrevalence = 'rare';
      _powerSources = [];
      _powerName.clear();
      _powerRules.clear();
    });
    if (editingIndex != null) {
      debugPrint(
        '[WorldBuilder] updated power system #$editingIndex template=${entry.template} name="${entry.name}"',
      );
    } else {
      debugPrint(
        '[WorldBuilder] added power system template=${entry.template} name="${entry.name}"',
      );
    }
    _scheduleSave();
  }

  void _applyPowerTemplate(String key) {
    final template = findPowerSystemTemplate(key);
    if (template == null) return;
    setState(() {
      _powerTemplate = key;
      _powerPrevalence = template.defaultPrevalence;
      _powerSources = List<String>.from(template.defaultSources);
      _powerName.text = template.defaultName;
      _powerRules.text = template.starterRules;
      _dirty = true;
    });
    _scheduleSave();
  }

  void _removePowerSystemAt(int index) {
    if (index < 0 || index >= _powerSystems.length) return;
    final removed = _powerSystems[index];
    setState(() {
      _powerSystems = List<PowerSystem>.from(_powerSystems)..removeAt(index);
      if (_editingPowerSystemIndex != null) {
        if (_editingPowerSystemIndex == index) {
          _editingPowerSystemIndex = null;
          _powerTemplate = 'custom';
          _powerPrevalence = 'rare';
          _powerSources = [];
          _powerName.clear();
          _powerRules.clear();
        } else if (_editingPowerSystemIndex! > index) {
          _editingPowerSystemIndex = _editingPowerSystemIndex! - 1;
        }
      }
      _dirty = true;
    });
    debugPrint(
      '[WorldBuilder] removed power system template=${removed.template} name="${removed.name}"',
    );
    _scheduleSave();
  }

  void _editPowerSystemAt(int index) {
    if (index < 0 || index >= _powerSystems.length) return;
    final p = _powerSystems[index];
    setState(() {
      _editingPowerSystemIndex = index;
      _powerTemplate = p.template;
      _powerPrevalence = p.prevalence.isEmpty ? 'rare' : p.prevalence;
      _powerSources = List<String>.from(p.sources);
      _powerName.text = p.name;
      _powerRules.text = p.rules;
    });
    debugPrint(
      '[WorldBuilder] editing power system #$index template=${p.template} name="${p.name}"',
    );
  }

  void _cancelPowerSystemEdit() {
    if (_editingPowerSystemIndex == null) return;
    setState(() {
      _editingPowerSystemIndex = null;
      _powerTemplate = 'custom';
      _powerPrevalence = 'rare';
      _powerSources = [];
      _powerName.clear();
      _powerRules.clear();
    });
    debugPrint('[WorldBuilder] cancelled power system edit');
  }

  // ---------------------------------------------------------------------------
  // Player grants (the protagonist's actual starting powers)
  // ---------------------------------------------------------------------------

  void _resetGrantComposer() {
    _editingPlayerGrantIndex = null;
    _grantLinkedPowerSystem = '';
    _grantName.clear();
    _grantDescription.clear();
    _grantTier.clear();
    _grantLimits.clear();
  }

  void _addPlayerGrantFromComposer() {
    final name = _grantName.text.trim();
    final description = _grantDescription.text.trim();
    if (name.isEmpty && description.isEmpty) {
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(
          content: Text(
            'Give the grant a name or a description before adding it.',
          ),
        ),
      );
      return;
    }
    final entry = PlayerGrant(
      name: name,
      linkedPowerSystem: _grantLinkedPowerSystem.trim(),
      description: description,
      tier: _grantTier.text.trim(),
      limits: _grantLimits.text.trim(),
    );
    final editingIndex = _editingPlayerGrantIndex;
    setState(() {
      if (editingIndex != null &&
          editingIndex >= 0 &&
          editingIndex < _playerGrants.length) {
        final next = List<PlayerGrant>.from(_playerGrants);
        next[editingIndex] = entry;
        _playerGrants = next;
      } else {
        _playerGrants = [..._playerGrants, entry];
      }
      _dirty = true;
      _resetGrantComposer();
    });
    debugPrint(
      editingIndex != null
          ? '[WorldBuilder] updated player grant #$editingIndex name="${entry.name}" '
              'linked="${entry.linkedPowerSystem}"'
          : '[WorldBuilder] added player grant name="${entry.name}" '
              'linked="${entry.linkedPowerSystem}" total=${_playerGrants.length}',
    );
    _scheduleSave();
  }

  void _removePlayerGrantAt(int index) {
    if (index < 0 || index >= _playerGrants.length) return;
    final removed = _playerGrants[index];
    setState(() {
      _playerGrants = List<PlayerGrant>.from(_playerGrants)..removeAt(index);
      if (_editingPlayerGrantIndex != null) {
        if (_editingPlayerGrantIndex == index) {
          _resetGrantComposer();
        } else if (_editingPlayerGrantIndex! > index) {
          _editingPlayerGrantIndex = _editingPlayerGrantIndex! - 1;
        }
      }
      _dirty = true;
    });
    debugPrint('[WorldBuilder] removed player grant name="${removed.name}"');
    _scheduleSave();
  }

  void _editPlayerGrantAt(int index) {
    if (index < 0 || index >= _playerGrants.length) return;
    final g = _playerGrants[index];
    setState(() {
      _editingPlayerGrantIndex = index;
      _grantLinkedPowerSystem = g.linkedPowerSystem;
      _grantName.text = g.name;
      _grantDescription.text = g.description;
      _grantTier.text = g.tier;
      _grantLimits.text = g.limits;
    });
    debugPrint(
      '[WorldBuilder] editing player grant #$index name="${g.name}"',
    );
  }

  void _cancelPlayerGrantEdit() {
    if (_editingPlayerGrantIndex == null) return;
    setState(() {
      _resetGrantComposer();
    });
    debugPrint('[WorldBuilder] cancelled player grant edit');
  }

  InputDecoration _fieldDecoration({
    required String labelText,
    required String tooltip,
    String? hintText,
    String? helperText,
  }) {
    return InputDecoration(
      labelText: labelText,
      hintText: hintText,
      helperText: helperText,
      suffixIcon: Tooltip(
        message: tooltip,
        child: const Icon(Icons.info_outline),
      ),
    );
  }

  Widget _labelWithTooltip(
    BuildContext context, {
    required String label,
    required String tooltip,
    TextStyle? style,
  }) {
    return Row(
      children: [
        Text(label, style: style ?? Theme.of(context).textTheme.titleSmall),
        const SizedBox(width: 6),
        Tooltip(
          message: tooltip,
          child: const Icon(Icons.info_outline, size: 16),
        ),
      ],
    );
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
        title: Text(_isCreationMode ? 'New world' : 'World builder'),
        bottom: TabBar(
          controller: _tabs,
          tabs: const [
            Tab(text: 'Identity'),
            Tab(text: 'Setting'),
            Tab(text: 'Player'),
          ],
        ),
        actions: [
          // Autosave spinner only makes sense once a Firestore doc exists.
          if (_dirty && !_isCreationMode)
            const Padding(
              padding: EdgeInsets.all(16),
              child: SizedBox(
                width: 16,
                height: 16,
                child: CircularProgressIndicator(strokeWidth: 2),
              ),
            ),
          if (_isCreationMode)
            Padding(
              padding: const EdgeInsets.only(right: 8),
              child: FilledButton.icon(
                onPressed: (_creating || _publishing) ? null : _createDraft,
                icon: _creating
                    ? const SizedBox(
                        width: 16,
                        height: 16,
                        child: CircularProgressIndicator(strokeWidth: 2),
                      )
                    : const Icon(Icons.save_outlined, size: 18),
                label: const Text('Create draft'),
              ),
            )
          else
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
                  _labelWithTooltip(
                    context,
                    label: 'Visibility',
                    tooltip:
                        'Private: only you can access. Unlisted: anyone with link can open. Public: appears in discovery.',
                    style: Theme.of(context).textTheme.labelLarge,
                  ),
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
    final config = context.watch<ConfigService>();
    return ListView(
      padding: const EdgeInsets.all(16),
      children: [
        TextField(
          controller: _title,
          decoration: _fieldDecoration(
            labelText: 'Title',
            tooltip:
                'Main world name shown in cards and sessions. Keep it short and memorable.',
          ),
        ),
        const SizedBox(height: 12),
        TextField(
          controller: _tagline,
          decoration: _fieldDecoration(
            labelText: 'Tagline (one line)',
            tooltip:
                'A one-line hook used in world listings. Think of this as your pitch sentence.',
          ),
        ),
        const SizedBox(height: 12),
        TextField(
          controller: _synopsis,
          decoration: _fieldDecoration(
            labelText: 'Synopsis',
            tooltip:
                'Short summary for players before they start. Explain premise and stakes.',
            helperText:
                'Leave blank to auto-generate at publish using the rest of your world setup.',
          ),
          minLines: 3,
          maxLines: 8,
        ),
        const SizedBox(height: 16),
        _labelWithTooltip(
          context,
          label: 'Categories (pick ≥1)',
          tooltip:
              'High-level gameplay tags for discovery and filtering. Pick at least one that best fits your world.',
        ),
        const SizedBox(height: 8),
        Wrap(
          spacing: 8,
          runSpacing: 8,
          children: [
            for (final c in config.categories)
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
        _labelWithTooltip(
          context,
          label: 'Detail tags (max 10)',
          tooltip:
              'Specific searchable keywords (e.g. dark-fantasy, time-loop). Use concise lowercase tags.',
        ),
        Row(
          children: [
            Expanded(
              child: TextField(
                controller: _detailTagInput,
                decoration: _fieldDecoration(
                  labelText: 'Add detail tag',
                  hintText: 'Add tag, press Enter',
                  tooltip:
                      'Type a custom tag and press Enter to add it. Tags are normalized automatically.',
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
    final config = context.watch<ConfigService>();
    return ListView(
      padding: const EdgeInsets.all(16),
      children: [
        TextField(
          controller: _era,
          decoration: _fieldDecoration(
            labelText: 'Era / time period',
            hintText: 'e.g. Late medieval cyberpunk fusion',
            tooltip:
                'When this world takes place. Can be historical, futuristic, or mixed timelines.',
          ),
        ),
        if (config.eras.isNotEmpty) ...[
          const SizedBox(height: 6),
          Text(
            'Quick picks (tap to fill the field above)',
            style: Theme.of(context).textTheme.bodySmall,
          ),
          const SizedBox(height: 4),
          Wrap(
            spacing: 6,
            runSpacing: 4,
            children: [
              for (final preset in config.eras)
                ActionChip(
                  label: Text(preset),
                  onPressed: () {
                    _era.text = preset;
                    setState(() => _dirty = true);
                    _scheduleSave();
                    debugPrint('[WorldBuilder] era preset picked: "$preset"');
                  },
                ),
            ],
          ),
        ],
        const SizedBox(height: 12),
        DropdownButtonFormField<String>(
          value: _techLevel,
          decoration: _fieldDecoration(
            labelText: 'Technology level',
            tooltip:
                'Baseline societal technology available in everyday life.',
          ),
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
        _labelWithTooltip(
          context,
          label: 'Power systems',
          tooltip:
              'Define how supernatural or special powers work in this world. You can add multiple systems.',
        ),
        const SizedBox(height: 6),
        Text(
          'Add 0..N systems (e.g. “System overlay + ritual magic + monsters”).',
          style: Theme.of(context).textTheme.bodySmall,
        ),
        const SizedBox(height: 10),
        DropdownButtonFormField<String>(
          value: _powerTemplate,
          decoration: _fieldDecoration(
            labelText: 'Template',
            tooltip:
                'Quick-start blueprint. Selecting one prefills fields that you can further customize.',
          ),
          items: [
            for (final t in kPowerSystemTemplates)
              DropdownMenuItem(
                value: t.key,
                child: Text('${t.displayName} — ${t.tagline}'),
              ),
          ],
          onChanged: (v) {
            if (v == null) return;
            _applyPowerTemplate(v);
          },
        ),
        const SizedBox(height: 8),
        TextField(
          controller: _powerName,
          decoration: _fieldDecoration(
            labelText: 'System name',
            hintText: 'e.g. The System, Nen, Arcane Circuits',
            tooltip:
                'Display name for this specific power system card.',
          ),
        ),
        const SizedBox(height: 8),
        DropdownButtonFormField<String>(
          value: _powerPrevalence,
          decoration: _fieldDecoration(
            labelText: 'Prevalence',
            tooltip:
                'How widely known/possessed this power is in the world at large. '
                'This does NOT grant the protagonist the power — use the '
                '"Granted to the protagonist" section under the Player tab for that.',
          ),
          items: [
            for (final p in config.powerPrevalence)
              DropdownMenuItem(value: p, child: Text(p)),
          ],
          onChanged: (v) {
            if (v == null) return;
            setState(() {
              _powerPrevalence = v;
              _dirty = true;
            });
            _scheduleSave();
          },
        ),
        const SizedBox(height: 8),
        _labelWithTooltip(
          context,
          label: 'Sources',
          tooltip:
              'Where power comes from (innate, learned, divine, technological, etc). Multi-select allowed.',
          style: Theme.of(context).textTheme.labelLarge,
        ),
        Wrap(
          spacing: 8,
          runSpacing: 8,
          children: [
            for (final s in config.powerSources)
              FilterChip(
                label: Text(s),
                selected: _powerSources.contains(s),
                onSelected: (v) {
                  setState(() {
                    if (v) {
                      if (!_powerSources.contains(s)) {
                        _powerSources = [..._powerSources, s];
                      }
                    } else {
                      _powerSources = _powerSources.where((x) => x != s).toList();
                    }
                    _dirty = true;
                  });
                  _scheduleSave();
                },
              ),
          ],
        ),
        const SizedBox(height: 8),
        TextField(
          controller: _powerRules,
          decoration: _fieldDecoration(
            labelText: 'Rules & costs (canon)',
            hintText:
                'Hard rules + tradeoffs the Story Engine must respect (e.g. "Costs: drains lifespan. Only the marked can wield it.")',
            tooltip:
                'Non-negotiable lore for this system. Include both how it works and what it costs in one block.',
          ),
          minLines: 4,
          maxLines: 10,
        ),
        const SizedBox(height: 8),
        if (_editingPowerSystemIndex != null)
          Text(
            'Editing power system #${_editingPowerSystemIndex! + 1}',
            style: Theme.of(context).textTheme.bodySmall,
          ),
        if (_editingPowerSystemIndex != null) const SizedBox(height: 6),
        Align(
          alignment: Alignment.centerLeft,
          child: Row(
            mainAxisSize: MainAxisSize.min,
            children: [
              FilledButton.icon(
                onPressed: _addPowerSystemFromComposer,
                icon: Icon(
                  _editingPowerSystemIndex == null ? Icons.add : Icons.save,
                ),
                label: Text(
                  _editingPowerSystemIndex == null
                      ? 'Add power system'
                      : 'Update power system',
                ),
              ),
              if (_editingPowerSystemIndex != null) ...[
                const SizedBox(width: 8),
                TextButton(
                  onPressed: _cancelPowerSystemEdit,
                  child: const Text('Cancel edit'),
                ),
              ],
            ],
          ),
        ),
        const SizedBox(height: 8),
        if (_powerSystems.isEmpty)
          Text(
            'No power systems added. This world will be treated as mundane.',
            style: Theme.of(context).textTheme.bodySmall,
          )
        else
          Column(
            children: [
              for (int i = 0; i < _powerSystems.length; i++)
                Card(
                  margin: const EdgeInsets.only(bottom: 8),
                  child: ListTile(
                    title: Text(
                      _powerSystems[i].name.trim().isEmpty
                          ? '(unnamed)'
                          : _powerSystems[i].name,
                    ),
                    subtitle: Text(
                      '${_powerSystems[i].template} · ${_powerSystems[i].prevalence}'
                      '${_powerSystems[i].sources.isEmpty ? '' : ' · ${_powerSystems[i].sources.join(', ')}'}',
                    ),
                    trailing: Row(
                      mainAxisSize: MainAxisSize.min,
                      children: [
                        IconButton(
                          tooltip: 'Edit this power system',
                          icon: const Icon(Icons.edit_outlined),
                          onPressed: () => _editPowerSystemAt(i),
                        ),
                        IconButton(
                          tooltip: 'Delete this power system',
                          icon: const Icon(Icons.delete_outline),
                          onPressed: () => _removePowerSystemAt(i),
                        ),
                      ],
                    ),
                  ),
                ),
            ],
          ),
        const SizedBox(height: 16),
        _labelWithTooltip(
          context,
          label: 'Tone (single choice)',
          tooltip:
              'Narrative wording style for the world (dark, heroic, comedic, etc). Pick one.',
        ),
        const SizedBox(height: 4),
        Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            for (final t in config.tones)
              RadioListTile<String>(
                title: Text(t),
                value: t,
                groupValue: _tone,
                dense: true,
                contentPadding: EdgeInsets.zero,
                onChanged: (v) {
                  if (v == null) return;
                  setState(() {
                    _tone = v;
                    _dirty = true;
                  });
                  _scheduleSave();
                  debugPrint('[WorldBuilder] tone -> $v');
                },
              ),
          ],
        ),
        const SizedBox(height: 16),
        _labelWithTooltip(
          context,
          label: 'Themes',
          tooltip:
              'Recurring ideas the story should revisit (survival, mystery, romance, politics, etc).',
        ),
        Wrap(
          spacing: 8,
          runSpacing: 8,
          children: [
            for (final t in config.themes)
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
        _labelWithTooltip(
          context,
          label: 'Factions',
          tooltip:
              'Major groups or organizations shaping conflict and alliances in the world.',
        ),
        Row(
          children: [
            Expanded(
              child: TextField(
                controller: _factionInput,
                decoration: _fieldDecoration(
                  labelText: 'Faction name',
                  hintText: 'Faction name',
                  tooltip:
                      'Type a faction and tap + to add it to the world.',
                ),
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
          decoration: _fieldDecoration(
            labelText: 'Cosmology (optional)',
            tooltip:
                'How reality is structured: planes, gods, afterlife, metaphysics, or universal laws.',
          ),
          minLines: 2,
          maxLines: 5,
        ),
        const SizedBox(height: 12),
        TextField(
          controller: _languagesCultures,
          decoration: _fieldDecoration(
            labelText: 'Languages & cultures (optional)',
            tooltip:
                'Key cultural norms, language groups, and social customs important to roleplay.',
          ),
          minLines: 2,
          maxLines: 5,
        ),
        const SizedBox(height: 12),
        TextField(
          controller: _loreCanon,
          decoration: _fieldDecoration(
            labelText: 'Lore canon (fed to Story Engine as world truth)',
            tooltip:
                'Core world truths and history. This is the strongest grounding context for the model.',
          ),
          minLines: 4,
          maxLines: 16,
        ),
      ],
    );
  }

  Widget _playerTab() {
    final config = context.watch<ConfigService>();
    // Make sure the saved archetype is at least an option in the dropdown,
    // so legacy values from older configs don't crash the form.
    final archetypeItems = <String>{
      ...config.archetypes,
      _playerArchetype,
    }.toList();
    return ListView(
      padding: const EdgeInsets.all(16),
      children: [
        TextField(
          controller: _playerName,
          decoration: _fieldDecoration(
            labelText: 'Default player name',
            tooltip:
                'Default protagonist name used at campaign start. Players can still roleplay differently.',
          ),
        ),
        const SizedBox(height: 12),
        _labelWithTooltip(
          context,
          label: 'Archetype',
          tooltip:
              'Default playstyle identity for the player character (warrior, rogue, scholar, etc).',
        ),
        DropdownButtonFormField<String>(
          value: _playerArchetype,
          decoration: _fieldDecoration(
            labelText: 'Archetype',
            tooltip:
                'Sets the initial character role flavor used in opening context.',
          ),
          items: [
            for (final a in archetypeItems)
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
            decoration: _fieldDecoration(
              labelText: 'Custom archetype',
              tooltip:
                  'Your own archetype label when the preset list does not fit.',
            ),
          ),
        ],
        const SizedBox(height: 12),
        TextField(
          controller: _backstory,
          decoration: _fieldDecoration(
            labelText: 'Backstory',
            tooltip:
                'Brief past history and motivation that explains who this player is at the start.',
          ),
          minLines: 3,
          maxLines: 10,
        ),
        const SizedBox(height: 12),
        TextField(
          controller: _startingLocation,
          decoration: _fieldDecoration(
            labelText: 'Starting location',
            tooltip:
                'Exact place where the first scene begins.',
          ),
        ),
        const SizedBox(height: 12),
        TextField(
          controller: _inventoryText,
          decoration: _fieldDecoration(
            labelText: 'Starting inventory (one item per line or comma-separated)',
            tooltip:
                'Items the player starts with. Separate by line break or commas.',
          ),
          minLines: 3,
          maxLines: 8,
        ),
        const SizedBox(height: 12),
        _labelWithTooltip(
          context,
          label: 'Starting health: $_startingHealth',
          tooltip:
              'Initial HP at campaign start. Lower values make openings more dangerous.',
        ),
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
        const SizedBox(height: 20),
        _buildPlayerGrantsSection(context),
        const SizedBox(height: 12),
        TextField(
          controller: _goals,
          decoration: _fieldDecoration(
            labelText: 'Goals hint (optional)',
            tooltip:
                'Optional near-term objectives to guide early quest direction.',
          ),
        ),
      ],
    );
  }

  /// "Granted to the protagonist" — concrete powers/traits the player character
  /// starts with. Unlike Power Systems (world rules), these are stamped onto
  /// the runtime `PlayerState.traits` and the Story Engine sees them as canon
  /// on every turn.
  Widget _buildPlayerGrantsSection(BuildContext context) {
    final theme = Theme.of(context);
    final linkedOptions = <String>{
      '',
      for (final p in _powerSystems)
        if (p.name.trim().isNotEmpty) p.name.trim(),
    }.toList();
    if (!linkedOptions.contains(_grantLinkedPowerSystem)) {
      linkedOptions.add(_grantLinkedPowerSystem);
    }
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        _labelWithTooltip(
          context,
          label: 'Granted to the protagonist',
          tooltip:
              'Concrete powers/traits the player character starts with. '
              'These are sent to the AI every turn as canon character state '
              '(unlike Power Systems, which only describe the world).',
        ),
        const SizedBox(height: 6),
        Text(
          'Add 0..N grants. Each is sent to the AI every turn as canon.',
          style: theme.textTheme.bodySmall,
        ),
        const SizedBox(height: 10),
        TextField(
          controller: _grantName,
          decoration: _fieldDecoration(
            labelText: 'Grant name',
            hintText: 'e.g. Spirit Fox bond, System overlay, Cinder hands',
            tooltip: 'Short display label for this grant.',
          ),
        ),
        const SizedBox(height: 8),
        DropdownButtonFormField<String>(
          value: _grantLinkedPowerSystem,
          decoration: _fieldDecoration(
            labelText: 'Linked power system (optional)',
            tooltip:
                'Tie this grant to one of the world\'s Power Systems for flavor. '
                'Pick "(none)" for mundane grants (e.g. "Olympic-grade swimmer").',
          ),
          items: [
            for (final name in linkedOptions)
              DropdownMenuItem(
                value: name,
                child: Text(name.isEmpty ? '(none)' : name),
              ),
          ],
          onChanged: (v) {
            if (v == null) return;
            setState(() {
              _grantLinkedPowerSystem = v;
              _dirty = true;
            });
          },
        ),
        const SizedBox(height: 8),
        TextField(
          controller: _grantDescription,
          decoration: _fieldDecoration(
            labelText: 'Description (concrete, present tense)',
            hintText:
                'e.g. You can summon a bound spirit fox at will. It scouts and warns of danger.',
            tooltip:
                'What the player can actually DO. Write in present tense, as a fact, not a suggestion.',
          ),
          minLines: 2,
          maxLines: 6,
        ),
        const SizedBox(height: 8),
        Row(
          children: [
            Expanded(
              child: TextField(
                controller: _grantTier,
                decoration: _fieldDecoration(
                  labelText: 'Tier (optional)',
                  hintText: 'novice / level 1 / master',
                  tooltip:
                      'Optional proficiency label. Loose free text.',
                ),
              ),
            ),
            const SizedBox(width: 8),
            Expanded(
              child: TextField(
                controller: _grantLimits,
                decoration: _fieldDecoration(
                  labelText: 'Limits (optional)',
                  hintText: 'Once per scene; costs 10 HP.',
                  tooltip:
                      'Costs, cooldowns or restrictions the AI must honor.',
                ),
              ),
            ),
          ],
        ),
        const SizedBox(height: 8),
        if (_editingPlayerGrantIndex != null)
          Text(
            'Editing grant #${_editingPlayerGrantIndex! + 1}',
            style: theme.textTheme.bodySmall,
          ),
        if (_editingPlayerGrantIndex != null) const SizedBox(height: 6),
        Align(
          alignment: Alignment.centerLeft,
          child: Row(
            mainAxisSize: MainAxisSize.min,
            children: [
              FilledButton.icon(
                onPressed: _addPlayerGrantFromComposer,
                icon: Icon(
                  _editingPlayerGrantIndex == null ? Icons.add : Icons.save,
                ),
                label: Text(
                  _editingPlayerGrantIndex == null
                      ? 'Add grant'
                      : 'Update grant',
                ),
              ),
              if (_editingPlayerGrantIndex != null) ...[
                const SizedBox(width: 8),
                TextButton(
                  onPressed: _cancelPlayerGrantEdit,
                  child: const Text('Cancel edit'),
                ),
              ],
            ],
          ),
        ),
        const SizedBox(height: 8),
        if (_playerGrants.isEmpty)
          Text(
            'This protagonist starts with no special powers.',
            style: theme.textTheme.bodySmall,
          )
        else
          Column(
            children: [
              for (int i = 0; i < _playerGrants.length; i++)
                Card(
                  margin: const EdgeInsets.only(bottom: 8),
                  child: ListTile(
                    title: Text(
                      _playerGrants[i].name.trim().isEmpty
                          ? '(unnamed)'
                          : _playerGrants[i].name,
                    ),
                    subtitle: Text(
                      [
                        if (_playerGrants[i].linkedPowerSystem.trim().isNotEmpty)
                          _playerGrants[i].linkedPowerSystem.trim(),
                        if (_playerGrants[i].tier.trim().isNotEmpty)
                          _playerGrants[i].tier.trim(),
                        if (_playerGrants[i].description.trim().isNotEmpty)
                          _playerGrants[i].description.trim(),
                      ].join(' · '),
                      maxLines: 3,
                      overflow: TextOverflow.ellipsis,
                    ),
                    isThreeLine:
                        _playerGrants[i].description.trim().length > 60,
                    trailing: Row(
                      mainAxisSize: MainAxisSize.min,
                      children: [
                        IconButton(
                          tooltip: 'Edit this grant',
                          icon: const Icon(Icons.edit_outlined),
                          onPressed: () => _editPlayerGrantAt(i),
                        ),
                        IconButton(
                          tooltip: 'Delete this grant',
                          icon: const Icon(Icons.delete_outline),
                          onPressed: () => _removePlayerGrantAt(i),
                        ),
                      ],
                    ),
                  ),
                ),
            ],
          ),
      ],
    );
  }
}

/// Modal shown while the LLM is composing a synopsis at publish time.
class _GeneratingSynopsisDialog extends StatelessWidget {
  const _GeneratingSynopsisDialog();

  @override
  Widget build(BuildContext context) {
    return AlertDialog(
      content: Row(
        mainAxisSize: MainAxisSize.min,
        children: const [
          SizedBox(
            width: 22,
            height: 22,
            child: CircularProgressIndicator(strokeWidth: 2),
          ),
          SizedBox(width: 16),
          Flexible(
            child: Text('Generating synopsis from your world…'),
          ),
        ],
      ),
    );
  }
}
