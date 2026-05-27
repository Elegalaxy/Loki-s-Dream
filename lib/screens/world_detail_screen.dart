import 'package:firebase_auth/firebase_auth.dart';
import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../models/game_options.dart';
import '../models/world.dart';
import '../providers/session_provider.dart';
import '../services/world_service.dart';
import '../widgets/new_game_dialog.dart';
import 'game_screen.dart';
import 'world_builder_screen.dart';

/// Read-only detail screen for a world (PRD §8 / Stage 4). Shows Identity,
/// Setting & Lore, and Player Setup sections from the world's `currentVersionId`.
///
/// "Try this world" spawns a new save slot via Stage 6's
/// [SessionProvider.createSaveFromWorld] (one save per call — does not
/// overwrite existing saves).
class WorldDetailScreen extends StatelessWidget {
  const WorldDetailScreen({super.key, required this.worldId});

  final String worldId;

  @override
  Widget build(BuildContext context) {
    final worlds = context.read<WorldService>();
    return Scaffold(
      appBar: AppBar(title: const Text('World')),
      body: StreamBuilder<World?>(
        stream: worlds.watchWorld(worldId),
        builder: (context, worldSnap) {
          if (worldSnap.connectionState == ConnectionState.waiting) {
            return const Center(child: CircularProgressIndicator());
          }
          final world = worldSnap.data;
          if (world == null) {
            return const Center(child: Text('World not found.'));
          }
          return StreamBuilder<WorldVersion?>(
            stream: worlds.watchCurrentVersion(worldId),
            builder: (context, versionSnap) {
              if (versionSnap.connectionState == ConnectionState.waiting) {
                return const Center(child: CircularProgressIndicator());
              }
              final version = versionSnap.data;
              if (version == null) {
                final user = FirebaseAuth.instance.currentUser;
                final isAuthor =
                    user != null && user.uid == world.authorUid && !world.isPreset;
                return Center(
                  child: Padding(
                    padding: const EdgeInsets.all(24),
                    child: Column(
                      mainAxisSize: MainAxisSize.min,
                      children: [
                        Text(
                          'This world has no published version yet.',
                          style: Theme.of(context).textTheme.bodyLarge,
                          textAlign: TextAlign.center,
                        ),
                        if (isAuthor) ...[
                          const SizedBox(height: 20),
                          FilledButton.icon(
                            icon: const Icon(Icons.edit_outlined),
                            label: const Text('Open world builder'),
                            onPressed: () {
                              Navigator.of(context).push<void>(
                                MaterialPageRoute(
                                  builder: (_) =>
                                      WorldBuilderScreen(worldId: worldId),
                                ),
                              );
                            },
                          ),
                        ],
                      ],
                    ),
                  ),
                );
              }
              return _WorldDetailBody(world: world, version: version);
            },
          );
        },
      ),
    );
  }
}

class _WorldDetailBody extends StatelessWidget {
  const _WorldDetailBody({required this.world, required this.version});

  final World world;
  final WorldVersion version;

  bool get _canDelete {
    final user = FirebaseAuth.instance.currentUser;
    return user != null && user.uid == world.authorUid && !world.isPreset;
  }

  Future<void> _confirmAndDeleteWorld(BuildContext context) async {
    final confirm = await showDialog<bool>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: const Text('Delete world?'),
        content: Text(
          'This will permanently delete "${world.title}" and all published versions.\n\n'
          'This action cannot be undone.',
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.of(ctx).pop(false),
            child: const Text('Cancel'),
          ),
          FilledButton(
            style: FilledButton.styleFrom(
              backgroundColor: Theme.of(ctx).colorScheme.error,
              foregroundColor: Theme.of(ctx).colorScheme.onError,
            ),
            onPressed: () => Navigator.of(ctx).pop(true),
            child: const Text('Delete'),
          ),
        ],
      ),
    );
    if (confirm != true || !context.mounted) return;

    final user = FirebaseAuth.instance.currentUser;
    if (user == null) return;

    try {
      await context.read<WorldService>().deleteWorld(
            worldId: world.id,
            authorUid: user.uid,
          );
      if (!context.mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('World deleted.')),
      );
      Navigator.of(context).popUntil((route) => route.isFirst);
    } catch (e) {
      debugPrint('[WorldDetail] delete failed: $e');
      if (!context.mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(content: Text('Could not delete world: $e')),
      );
    }
  }

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    return ListView(
      padding: const EdgeInsets.all(16),
      children: [
        Row(
          children: [
            Expanded(
              child: Text(world.title, style: theme.textTheme.headlineSmall),
            ),
            if (world.isPreset)
              Container(
                padding: const EdgeInsets.symmetric(
                    horizontal: 8, vertical: 2),
                decoration: BoxDecoration(
                  color: theme.colorScheme.primaryContainer,
                  borderRadius: BorderRadius.circular(12),
                ),
                child: Text(
                  'PRESET',
                  style: theme.textTheme.labelSmall?.copyWith(
                    color: theme.colorScheme.onPrimaryContainer,
                    letterSpacing: 1.2,
                  ),
                ),
              ),
          ],
        ),
        Text('by @${world.authorHandle} (${world.authorDisplayName})',
            style: theme.textTheme.bodySmall),
        const SizedBox(height: 16),
        Text(world.shortDescription, style: theme.textTheme.titleSmall),
        const SizedBox(height: 8),
        Text(world.longDescription, style: theme.textTheme.bodyMedium),
        const SizedBox(height: 12),
        Wrap(
          spacing: 6,
          runSpacing: 4,
          children: [
            for (final t in world.tagCategories) _Tag(label: t, isCategory: true),
            for (final t in world.detailTags) _Tag(label: t, isCategory: false),
          ],
        ),
        const Divider(height: 32),

        Text('Setting & Lore', style: theme.textTheme.titleMedium),
        const SizedBox(height: 8),
        _LabelValue(label: 'Genre', value: _humanEnum(version.genre.name)),
        _LabelValue(label: 'Tone', value: _humanEnum(version.tone.name)),
        if (version.themes.isNotEmpty)
          _LabelValue(label: 'Themes', value: version.themes.join(', ')),
        if (version.timePeriod.isNotEmpty)
          _LabelValue(label: 'Time period', value: version.timePeriod),
        if (version.technologyLevel.isNotEmpty)
          _LabelValue(label: 'Technology', value: version.technologyLevel),
        if (version.powerSystems.isNotEmpty) ...[
          const SizedBox(height: 4),
          Text('Power systems', style: theme.textTheme.labelLarge),
          const SizedBox(height: 4),
          for (final p in version.powerSystems) ...[
            Text(
              '  • ${p.name.trim().isEmpty ? '(unnamed)' : p.name}'
              ' (${p.template}, ${p.prevalence})',
            ),
            if (p.rules.trim().isNotEmpty)
              Padding(
                padding: const EdgeInsets.only(left: 16, top: 2, bottom: 2),
                child: Text(p.rules, style: theme.textTheme.bodySmall),
              ),
          ],
        ],
        if (version.factions.isNotEmpty) ...[
          const SizedBox(height: 4),
          Text('Factions', style: theme.textTheme.labelLarge),
          for (final f in version.factions) Text('  • $f'),
        ],
        if (version.importantLocations.isNotEmpty) ...[
          const SizedBox(height: 4),
          Text('Important locations', style: theme.textTheme.labelLarge),
          for (final l in version.importantLocations) Text('  • $l'),
        ],
        const SizedBox(height: 8),
        Text('Overview', style: theme.textTheme.labelLarge),
        Text(version.worldOverview, style: theme.textTheme.bodyMedium),

        const Divider(height: 32),

        Text('Player Setup', style: theme.textTheme.titleMedium),
        const SizedBox(height: 8),
        _LabelValue(
          label: 'Starting location',
          value: version.playerStartingLocation,
        ),
        _LabelValue(
          label: 'Starting HP',
          value: version.playerStartingHealth.toString(),
        ),
        if (version.difficultyOverride != null)
          _LabelValue(
            label: 'Suggested difficulty',
            value: _humanEnum(version.difficultyOverride!.name),
          ),
        const SizedBox(height: 6),
        Text('Opening', style: theme.textTheme.labelLarge),
        Text(version.playerStartingDescription,
            style: theme.textTheme.bodyMedium),
        if (version.playerStartingInventory.isNotEmpty) ...[
          const SizedBox(height: 6),
          Text('Starting inventory', style: theme.textTheme.labelLarge),
          for (final i in version.playerStartingInventory) Text('  • $i'),
        ],

        const SizedBox(height: 32),
        if (_canDelete)
          OutlinedButton.icon(
            onPressed: () => _confirmAndDeleteWorld(context),
            icon: const Icon(Icons.delete_outline),
            label: const Text('Delete world'),
          ),
        if (_canDelete) const SizedBox(height: 12),
        _TryThisWorldButton(world: world, version: version),
        const SizedBox(height: 24),
      ],
    );
  }
}

class _LabelValue extends StatelessWidget {
  const _LabelValue({required this.label, required this.value});

  final String label;
  final String value;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    return Padding(
      padding: const EdgeInsets.symmetric(vertical: 2),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          SizedBox(
            width: 130,
            child: Text(label, style: theme.textTheme.labelLarge),
          ),
          Expanded(child: Text(value, style: theme.textTheme.bodyMedium)),
        ],
      ),
    );
  }
}

class _Tag extends StatelessWidget {
  const _Tag({required this.label, required this.isCategory});

  final String label;
  final bool isCategory;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 2),
      decoration: BoxDecoration(
        color: isCategory
            ? theme.colorScheme.secondaryContainer
            : theme.colorScheme.surfaceContainerHighest,
        borderRadius: BorderRadius.circular(10),
      ),
      child: Text(
        isCategory ? label : '#$label',
        style: theme.textTheme.labelSmall,
      ),
    );
  }
}

class _TryThisWorldButton extends StatelessWidget {
  const _TryThisWorldButton({required this.world, required this.version});

  final World world;
  final WorldVersion version;

  /// Pre-fills the NewGameDialog:
  /// - difficulty: world's suggested override, falling back to the player's
  ///   current run difficulty, then defaults. (Still changeable in the dialog.)
  /// - deathModel / lethalWarning: carry over from the player's current run
  ///   so swapping worlds doesn't lose their preferred punishment level.
  GameOptions _initialOptions(BuildContext context) {
    final current = context.read<SessionProvider>().session?.gameOptions ??
        GameOptions.defaults();
    return current.copyWith(
      difficulty: version.difficultyOverride ?? current.difficulty,
    );
  }

  Future<void> _confirmAndStart(BuildContext context) async {
    debugPrint(
      '[WorldDetail] Try this world tapped world=${world.id} version=${version.versionId}',
    );
    final initial = _initialOptions(context);
    final selection = await NewGameDialog.show(
      context,
      initial: initial,
      currentVersionId: version.versionId,
    );
    if (selection == null || !context.mounted) return;

    final provider = context.read<SessionProvider>();
    final messenger = ScaffoldMessenger.of(context);
    final nav = Navigator.of(context);
    try {
      debugPrint(
        '[WorldDetail] createSaveFromWorld world=${world.id} '
        'version=${version.versionId} versionMode=${selection.versionMode.name} '
        'options=${selection.options.toMap()}',
      );
      final saveId = await provider.createSaveFromWorld(
        world: world,
        version: version,
        versionMode: selection.versionMode,
        options: selection.options,
      );
      if (saveId == null || !context.mounted) {
        debugPrint('[WorldDetail] createSaveFromWorld returned null saveId');
        messenger.showSnackBar(
          const SnackBar(content: Text('Could not start a new save.')),
        );
        return;
      }
      nav.pop();
      await nav.push(
        MaterialPageRoute<void>(builder: (_) => GameScreen(saveId: saveId)),
      );
    } catch (e) {
      debugPrint('[WorldDetail] start failed: $e');
      if (!context.mounted) return;
      messenger.showSnackBar(
        SnackBar(content: Text('Could not start: $e')),
      );
    }
  }

  @override
  Widget build(BuildContext context) {
    return SizedBox(
      width: double.infinity,
      child: FilledButton.icon(
        icon: const Icon(Icons.play_arrow),
        label: const Text('Try this world'),
        onPressed: () => _confirmAndStart(context),
      ),
    );
  }
}

String _humanEnum(String name) {
  // camelCase -> Title Case with spaces
  if (name.isEmpty) return name;
  final buf = StringBuffer();
  for (int i = 0; i < name.length; i++) {
    final c = name[i];
    if (i > 0 && c == c.toUpperCase() && c != c.toLowerCase()) {
      buf.write(' ');
    }
    buf.write(i == 0 ? c.toUpperCase() : c);
  }
  return buf.toString();
}
