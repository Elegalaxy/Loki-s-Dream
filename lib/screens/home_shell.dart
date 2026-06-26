import 'package:firebase_auth/firebase_auth.dart';
import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../models/gemini_model_option.dart';
import '../models/llm_backend_prefs.dart';
import '../models/session.dart';
import '../models/world.dart';
import '../providers/session_provider.dart';
import '../services/llm_prefs_store.dart';
import '../services/user_service.dart';
import '../services/world_service.dart';
import '../widgets/model_indicator.dart';
import '../widgets/new_game_dialog.dart';
import '../widgets/world_list_card.dart';
import 'game_screen.dart';
import 'library_screen.dart';
import 'settings_screen.dart';
import 'world_builder_screen.dart';

/// Global tab selector for the Home shell. Anything that pops back to the
/// home tree (e.g. Game Over overlay after a deleted world) can write here
/// to switch tabs. 0 = My worlds, 1 = Library, 2 = Continue.
final ValueNotifier<int> homeTabIndex = ValueNotifier<int>(0);

/// Opens [WorldBuilderScreen] in **creation mode** — no Firestore doc is
/// written here. The builder itself mints `worlds/{id}` when the user taps
/// "Create draft" (or "Publish"). Backing out before that discards the form.
///
/// We still pre-check the user has a profile so we can short-circuit with a
/// friendly snackbar instead of letting the builder fail on Create.
Future<void> _openNewWorldBuilder(BuildContext context, String authorUid) async {
  final profile = await context.read<UserService>().getProfile(authorUid);
  if (!context.mounted) return;
  if (profile == null) {
    ScaffoldMessenger.of(context).showSnackBar(
      const SnackBar(content: Text('Complete your profile first.')),
    );
    return;
  }
  debugPrint('[HomeShell] New world → WorldBuilderScreen (creation mode) uid=$authorUid');
  await Navigator.of(context).push<void>(
    MaterialPageRoute(
      builder: (_) => const WorldBuilderScreen(),
    ),
  );
}

/// Signed-in home hub: sidebar switches **My worlds** vs **Library**, with a
/// persistent **Resume** affordance for the active Firestore session.
class HomeShell extends StatefulWidget {
  const HomeShell({super.key});

  @override
  State<HomeShell> createState() => _HomeShellState();
}

class _HomeShellState extends State<HomeShell> {
  int _selectedIndex = 0;

  static const double _railBreakpoint = 720;

  @override
  void initState() {
    super.initState();
    _selectedIndex = homeTabIndex.value;
    homeTabIndex.addListener(_onHomeTabIndexChanged);
  }

  @override
  void dispose() {
    homeTabIndex.removeListener(_onHomeTabIndexChanged);
    super.dispose();
  }

  void _onHomeTabIndexChanged() {
    if (!mounted) return;
    final next = homeTabIndex.value;
    if (next == _selectedIndex) return;
    debugPrint('[HomeShell] homeTabIndex -> $next (external)');
    setState(() => _selectedIndex = next);
  }

  void _setTab(int i) {
    if (i == _selectedIndex) return;
    setState(() => _selectedIndex = i);
    homeTabIndex.value = i;
  }

  Future<void> _openResume(BuildContext context) async {
    final provider = context.read<SessionProvider>();
    final recent = provider.mostRecentSave;
    if (recent == null) {
      debugPrint('[HomeShell] Resume ignored: no saves yet');
      return;
    }
    debugPrint('[HomeShell] Resume → GameScreen(saveId=${recent.saveId})');
    await Navigator.of(context).push(
      MaterialPageRoute<void>(builder: (_) => GameScreen(saveId: recent.saveId)),
    );
  }

  Future<void> _startNewGame(BuildContext context) async {
    final provider = context.read<SessionProvider>();
    if (!provider.bootstrapped) return;
    final recent = provider.mostRecentSave;
    if (recent == null || recent.worldId.isEmpty) {
      debugPrint('[HomeShell] New game ignored: no recent save with world');
      return;
    }

    debugPrint(
      '[HomeShell] New game → resolving world ${recent.worldId} '
      '(from recent save ${recent.saveId})',
    );
    final worlds = context.read<WorldService>();
    final messenger = ScaffoldMessenger.of(context);

    World? world;
    WorldVersion? version;
    try {
      world = await worlds.getWorld(recent.worldId);
      // For "new game" we always spawn against the world's current version,
      // regardless of what version the prior save was pinned to.
      final vid = world?.currentVersionId;
      version = (world == null || vid == null)
          ? null
          : await worlds.getVersion(world.id, vid);
    } catch (e) {
      debugPrint('[HomeShell] New game world fetch failed: $e');
    }

    if (!context.mounted) return;

    if (world == null || version == null) {
      debugPrint(
        '[HomeShell] New game aborted: world or version missing '
        '(world=${world != null}, version=${version != null}). Switching to Library.',
      );
      messenger.showSnackBar(
        const SnackBar(
          content: Text(
            'The original world is no longer available. Pick a new world.',
          ),
        ),
      );
      _setTab(1);
      return;
    }

    debugPrint('[HomeShell] New game dialog (world="${world.title}")');
    final selection = await NewGameDialog.show(
      context,
      initial: provider.session?.gameOptions,
      currentVersionId: version.versionId,
    );
    if (selection == null || !context.mounted) return;

    debugPrint(
      '[HomeShell] createSaveFromWorld world=${world.id} '
      'versionMode=${selection.versionMode.name} options=${selection.options.toMap()}',
    );
    final saveId = await provider.createSaveFromWorld(
      world: world,
      version: version,
      versionMode: selection.versionMode,
      options: selection.options,
    );
    if (saveId == null || !context.mounted) return;
    await Navigator.of(context).push(
      MaterialPageRoute<void>(builder: (_) => GameScreen(saveId: saveId)),
    );
  }

  @override
  Widget build(BuildContext context) {
    final user = FirebaseAuth.instance.currentUser;
    final uid = user?.uid;
    if (uid == null) {
      return const Scaffold(
        body: Center(child: Text('Not signed in.')),
      );
    }

    return LayoutBuilder(
      builder: (context, constraints) {
        final useRail = constraints.maxWidth >= _railBreakpoint;
        return Scaffold(
          appBar: AppBar(
            title: const Text("Loki's Dream"),
            actions: [
              const Center(child: ModelIndicator()),
              IconButton(
                icon: const Icon(Icons.settings_outlined),
                tooltip: 'Settings',
                onPressed: () {
                  Navigator.of(context).push(
                    MaterialPageRoute<void>(
                      builder: (_) => const SettingsScreen(),
                    ),
                  );
                },
              ),
            ],
          ),
          drawer: useRail
              ? null
              : Drawer(
                  child: ListView(
                    padding: const EdgeInsets.symmetric(vertical: 8),
                    children: [
                      const DrawerHeader(
                        decoration: BoxDecoration(),
                        child: Align(
                          alignment: Alignment.bottomLeft,
                          child: Text(
                            'Home',
                            style: TextStyle(fontSize: 22),
                          ),
                        ),
                      ),
                      ListTile(
                        leading: const Icon(Icons.folder_outlined),
                        title: const Text('My worlds'),
                        selected: _selectedIndex == 0,
                        onTap: () {
                          _setTab(0);
                          Navigator.of(context).pop();
                        },
                      ),
                      ListTile(
                        leading: const Icon(Icons.public_outlined),
                        title: const Text('Library'),
                        selected: _selectedIndex == 1,
                        onTap: () {
                          _setTab(1);
                          Navigator.of(context).pop();
                        },
                      ),
                      ListTile(
                        leading: const Icon(Icons.bookmark_border),
                        title: const Text('Continue'),
                        selected: _selectedIndex == 2,
                        onTap: () {
                          _setTab(2);
                          Navigator.of(context).pop();
                        },
                      ),
                    ],
                  ),
                ),
          body: Row(
            children: [
              if (useRail)
                NavigationRail(
                  extended: constraints.maxWidth >= 900,
                  selectedIndex: _selectedIndex,
                  onDestinationSelected: _setTab,
                  // When extended is true, Flutter requires labelType none (labels show beside icons).
                  labelType: constraints.maxWidth >= 900
                      ? NavigationRailLabelType.none
                      : NavigationRailLabelType.selected,
                  destinations: const [
                    NavigationRailDestination(
                      icon: Icon(Icons.folder_outlined),
                      selectedIcon: Icon(Icons.folder),
                      label: Text('My worlds'),
                    ),
                    NavigationRailDestination(
                      icon: Icon(Icons.public_outlined),
                      selectedIcon: Icon(Icons.public),
                      label: Text('Library'),
                    ),
                    NavigationRailDestination(
                      icon: Icon(Icons.bookmark_border),
                      selectedIcon: Icon(Icons.bookmark),
                      label: Text('Continue'),
                    ),
                  ],
                ),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.stretch,
                  children: [
                    _ResumeBar(
                      onResume: () => _openResume(context),
                      onNewGame: () => _startNewGame(context),
                    ),
                    Expanded(
                      child: switch (_selectedIndex) {
                        0 => MyWorldsBody(authorUid: uid),
                        1 => const LibraryBody(),
                        _ => const ContinueBody(),
                      },
                    ),
                  ],
                ),
              ),
            ],
          ),
        );
      },
    );
  }
}

class _ResumeBar extends StatelessWidget {
  const _ResumeBar({
    required this.onResume,
    required this.onNewGame,
  });

  final VoidCallback onResume;
  final VoidCallback onNewGame;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    return Material(
      color: theme.colorScheme.surfaceContainerHighest.withValues(alpha: 0.6),
      child: Padding(
        padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 10),
        child: Consumer<SessionProvider>(
          builder: (context, provider, _) {
            if (!provider.bootstrapped) {
              return Row(
                children: [
                  SizedBox(
                    width: 18,
                    height: 18,
                    child: CircularProgressIndicator(
                      strokeWidth: 2,
                      color: theme.colorScheme.primary,
                    ),
                  ),
                  const SizedBox(width: 12),
                  Expanded(
                    child: Text(
                      'Loading saves…',
                      style: theme.textTheme.bodyMedium,
                    ),
                  ),
                ],
              );
            }
            final llmPrefs = context.watch<LlmPrefsStore>();
            final recent = provider.mostRecentSave;
            if (recent == null) {
              return Row(
                children: [
                  Expanded(
                    child: Text(
                      'No saves yet. Pick a world in the Library or My worlds '
                      'and tap “Try this world” to start.',
                      style: theme.textTheme.bodySmall,
                    ),
                  ),
                  const SizedBox(width: 8),
                  Tooltip(
                    message: 'Pick a world first',
                    child: OutlinedButton.icon(
                      onPressed: null,
                      icon: const Icon(Icons.restart_alt, size: 20),
                      label: const Text('New game'),
                    ),
                  ),
                ],
              );
            }
            final hasWorld = recent.worldId.isNotEmpty;
            final isProcessing = recent.status == SessionStatus.processingAction;
            final meta = StringBuffer(recent.label.isEmpty
                ? 'Untitled run'
                : recent.label)
              ..write(' · Turn ${recent.currentTurn}')
              ..write(' · ')
              ..write(_statusPretty(recent.status));
            if (recent.status == SessionStatus.gameOver) {
              meta.write(' · Game over');
            }
            if (recent.worldTitle.isNotEmpty) {
              meta.write(' · ${recent.worldTitle}');
            }
            // Model is per-account now — read straight from LlmPrefsStore so
            // the Resume bar reflects the user's choice even before they
            // open any save.
            final modelId = llmPrefs.geminiModelId;
            return LayoutBuilder(
              builder: (context, c) {
                final narrow = c.maxWidth < 480;
                return Column(
                  crossAxisAlignment: CrossAxisAlignment.stretch,
                  children: [
                    Row(
                      children: [
                        Icon(
                          Icons.save_outlined,
                          size: 22,
                          color: theme.colorScheme.primary,
                        ),
                        const SizedBox(width: 10),
                        Expanded(
                          child: Text(
                            meta.toString(),
                            style: theme.textTheme.bodyMedium,
                            maxLines: narrow ? 2 : 1,
                            overflow: TextOverflow.ellipsis,
                          ),
                        ),
                        const SizedBox(width: 8),
                        Wrap(
                          spacing: 8,
                          runSpacing: 8,
                          alignment: WrapAlignment.end,
                          children: [
                            Tooltip(
                              message: hasWorld
                                  ? ''
                                  : 'Pick a world first',
                              child: OutlinedButton.icon(
                                onPressed:
                                    !hasWorld || isProcessing ? null : onNewGame,
                                icon: const Icon(Icons.restart_alt, size: 20),
                                label: const Text('New game'),
                              ),
                            ),
                            FilledButton.tonalIcon(
                              onPressed: onResume,
                              icon: const Icon(Icons.play_arrow),
                              label: const Text('Resume'),
                            ),
                          ],
                        ),
                      ],
                    ),
                    const SizedBox(height: 4),
                    Padding(
                      padding: const EdgeInsets.only(left: 32),
                      child: _ModelChipLine(
                        llmPrefs: llmPrefs,
                        sessionModelId: modelId,
                      ),
                    ),
                  ],
                );
              },
            );
          },
        ),
      ),
    );
  }
}

/// Short-form provider + model indicator for the Resume bar.
/// Examples: "Gemini · 2.5 Flash", "Ollama · llama3.2".
class _ModelChipLine extends StatelessWidget {
  const _ModelChipLine({
    required this.llmPrefs,
    required this.sessionModelId,
  });

  final LlmPrefsStore llmPrefs;
  final String sessionModelId;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    if (!llmPrefs.ready) {
      return Text(
        'Backend: loading…',
        style: theme.textTheme.bodySmall?.copyWith(
          color: theme.colorScheme.onSurfaceVariant,
        ),
      );
    }
    final IconData icon;
    final String label;
    if (llmPrefs.provider == StoryLlmProvider.ollama) {
      icon = Icons.dns_outlined;
      final m = llmPrefs.ollamaModel.trim();
      label = m.isEmpty ? '(model not set)' : m;
    } else {
      icon = Icons.cloud_outlined;
      label = _shortGeminiName(
        GeminiModelCatalog.byIdOrDefault(sessionModelId).displayName,
      );
    }
    return Row(
      children: [
        Icon(
          icon,
          size: 14,
          color: theme.colorScheme.onSurfaceVariant,
        ),
        const SizedBox(width: 6),
        Flexible(
          child: Text(
            label,
            style: theme.textTheme.bodySmall?.copyWith(
              color: theme.colorScheme.onSurfaceVariant,
            ),
            maxLines: 1,
            overflow: TextOverflow.ellipsis,
          ),
        ),
      ],
    );
  }

  /// Drops the "Gemini " prefix from the catalog's display name so the chip
  /// stays compact next to the cloud icon. "Gemini 2.5 Flash" -> "2.5 Flash".
  String _shortGeminiName(String displayName) {
    const prefix = 'Gemini ';
    if (displayName.startsWith(prefix)) {
      return displayName.substring(prefix.length);
    }
    return displayName;
  }
}

String _statusPretty(SessionStatus s) {
  switch (s) {
    case SessionStatus.idle:
      return 'Ready';
    case SessionStatus.processingAction:
      return 'Thinking…';
    case SessionStatus.rejected:
      return 'Rejected';
    case SessionStatus.gameOver:
      return 'Game over';
  }
}

/// Continue tab body: lists every `sessions/{uid}/saves/{saveId}` doc with
/// resume / rename / delete actions. Sorted most-recently-played first by
/// [SessionProvider.saves].
class ContinueBody extends StatelessWidget {
  const ContinueBody({super.key});

  @override
  Widget build(BuildContext context) {
    return Consumer<SessionProvider>(
      builder: (context, provider, _) {
        if (!provider.bootstrapped) {
          return const Center(child: CircularProgressIndicator());
        }
        final saves = provider.saves;
        if (saves.isEmpty) {
          return Center(
            child: Padding(
              padding: const EdgeInsets.all(32),
              child: Column(
                mainAxisSize: MainAxisSize.min,
                children: [
                  Icon(
                    Icons.bookmark_border,
                    size: 56,
                    color: Theme.of(context).colorScheme.primary,
                  ),
                  const SizedBox(height: 16),
                  Text(
                    'No saves yet',
                    style: Theme.of(context).textTheme.titleMedium,
                    textAlign: TextAlign.center,
                  ),
                  const SizedBox(height: 8),
                  Text(
                    'Open a world from Library or My worlds and tap '
                    '“Try this world”. Each run creates its own save slot here.',
                    style: Theme.of(context).textTheme.bodySmall,
                    textAlign: TextAlign.center,
                  ),
                ],
              ),
            ),
          );
        }
        return ListView.separated(
          padding: const EdgeInsets.all(16),
          itemCount: saves.length,
          separatorBuilder: (_, __) => const SizedBox(height: 12),
          itemBuilder: (context, i) => _SaveListTile(summary: saves[i]),
        );
      },
    );
  }
}

class _SaveListTile extends StatelessWidget {
  const _SaveListTile({required this.summary});

  final SaveSummary summary;

  Future<void> _openResume(BuildContext context) async {
    debugPrint(
      '[ContinueBody] resume saveId=${summary.saveId} '
      'turn=${summary.currentTurn} mode=${summary.versionMode.name}',
    );
    await Navigator.of(context).push(
      MaterialPageRoute<void>(
        builder: (_) => GameScreen(saveId: summary.saveId),
      ),
    );
  }

  Future<void> _showRenameDialog(BuildContext context) async {
    final controller = TextEditingController(text: summary.label);
    final provider = context.read<SessionProvider>();
    final next = await showDialog<String>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: const Text('Rename save'),
        content: TextField(
          controller: controller,
          autofocus: true,
          decoration: const InputDecoration(labelText: 'Label'),
          onSubmitted: (v) => Navigator.of(ctx).pop(v.trim()),
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.of(ctx).pop(),
            child: const Text('Cancel'),
          ),
          FilledButton(
            onPressed: () => Navigator.of(ctx).pop(controller.text.trim()),
            child: const Text('Save'),
          ),
        ],
      ),
    );
    controller.dispose();
    if (next == null || next.isEmpty) return;
    debugPrint(
      '[ContinueBody] rename saveId=${summary.saveId} "${summary.label}" -> "$next"',
    );
    await provider.renameSave(summary.saveId, next);
  }

  Future<void> _confirmAndDelete(BuildContext context) async {
    final provider = context.read<SessionProvider>();
    final confirmed = await showDialog<bool>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: const Text('Delete save?'),
        content: Text(
          'Permanently delete "${summary.label.isEmpty ? 'this save' : summary.label}"? '
          'This cannot be undone.',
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
    if (confirmed != true) return;
    debugPrint('[ContinueBody] delete saveId=${summary.saveId}');
    await provider.deleteSave(summary.saveId);
  }

  String _lastPlayedLabel(DateTime? when) {
    if (when == null) return 'never played';
    final now = DateTime.now();
    final diff = now.difference(when);
    if (diff.inSeconds < 60) return 'just now';
    if (diff.inMinutes < 60) return '${diff.inMinutes}m ago';
    if (diff.inHours < 24) return '${diff.inHours}h ago';
    if (diff.inDays < 7) return '${diff.inDays}d ago';
    String pad(int v) => v.toString().padLeft(2, '0');
    return '${when.year}-${pad(when.month)}-${pad(when.day)}';
  }

  String _modeBadge() => summary.versionMode == VersionMode.pinned
      ? 'PINNED ${summary.pinnedVersionId ?? ""}'
      : 'LATEST';

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final isDead = summary.status == SessionStatus.gameOver;
    final hasWorld = summary.worldId.isNotEmpty;
    final subtitle = StringBuffer()
      ..write(summary.worldTitle.isEmpty
          ? '(no world)'
          : summary.worldTitle)
      ..write(' · Turn ${summary.currentTurn}')
      ..write(' · HP ${summary.healthForDisplay}')
      ..write(' · ${_lastPlayedLabel(summary.lastPlayedAt)}');
    return Card(
      child: ListTile(
        leading: Icon(
          isDead ? Icons.dangerous_outlined : Icons.bookmark,
          color:
              isDead ? theme.colorScheme.error : theme.colorScheme.primary,
        ),
        title: Row(
          children: [
            Expanded(
              child: Text(
                summary.label.isEmpty ? 'Untitled run' : summary.label,
                style: theme.textTheme.titleMedium,
                overflow: TextOverflow.ellipsis,
              ),
            ),
            const SizedBox(width: 8),
            Container(
              padding:
                  const EdgeInsets.symmetric(horizontal: 6, vertical: 2),
              decoration: BoxDecoration(
                color: theme.colorScheme.surfaceContainerHighest,
                borderRadius: BorderRadius.circular(8),
              ),
              child: Text(
                _modeBadge(),
                style: theme.textTheme.labelSmall?.copyWith(
                  color: theme.colorScheme.onSurfaceVariant,
                  letterSpacing: 0.8,
                ),
                maxLines: 1,
                overflow: TextOverflow.ellipsis,
              ),
            ),
          ],
        ),
        subtitle: Padding(
          padding: const EdgeInsets.only(top: 4),
          child: Text(subtitle.toString(),
              style: theme.textTheme.bodySmall, maxLines: 2),
        ),
        trailing: Row(
          mainAxisSize: MainAxisSize.min,
          children: [
            IconButton(
              tooltip: hasWorld ? 'Resume' : 'World missing',
              icon: const Icon(Icons.play_arrow),
              onPressed: hasWorld ? () => _openResume(context) : null,
            ),
            PopupMenuButton<String>(
              itemBuilder: (_) => const [
                PopupMenuItem(value: 'rename', child: Text('Rename')),
                PopupMenuItem(value: 'delete', child: Text('Delete')),
              ],
              onSelected: (v) {
                if (v == 'rename') _showRenameDialog(context);
                if (v == 'delete') _confirmAndDelete(context);
              },
            ),
          ],
        ),
        onTap: hasWorld ? () => _openResume(context) : null,
      ),
    );
  }
}

/// Worlds where `authorUid` matches (includes presets you seeded + future
/// authored worlds).
class MyWorldsBody extends StatelessWidget {
  const MyWorldsBody({super.key, required this.authorUid});

  final String authorUid;

  @override
  Widget build(BuildContext context) {
    final worlds = context.read<WorldService>();
    return StreamBuilder<List<World>>(
      stream: worlds.watchWorldsAuthoredBy(authorUid),
      builder: (context, snap) {
        if (snap.connectionState == ConnectionState.waiting) {
          return const Center(child: CircularProgressIndicator());
        }
        if (snap.hasError) {
          return Center(
            child: Padding(
              padding: const EdgeInsets.all(24),
              child: SelectableText(
                'Could not load your worlds:\n${snap.error}\n\n'
                'If this mentions an index, create the Firestore composite index '
                'for worlds (authorUid + createdAt) — see firestore.indexes.json.',
                style: Theme.of(context).textTheme.bodyMedium?.copyWith(
                      color: Theme.of(context).colorScheme.error,
                    ),
              ),
            ),
          );
        }
        final items = snap.data ?? const <World>[];
        if (items.isEmpty) {
          return Stack(
            children: [
              Center(
                child: Padding(
                  padding: const EdgeInsets.all(32),
                  child: Column(
                    mainAxisSize: MainAxisSize.min,
                    children: [
                      Icon(
                        Icons.folder_open_outlined,
                        size: 56,
                        color: Theme.of(context).colorScheme.primary,
                      ),
                      const SizedBox(height: 16),
                      Text(
                        'No worlds yet',
                        style: Theme.of(context).textTheme.titleMedium,
                        textAlign: TextAlign.center,
                      ),
                      const SizedBox(height: 8),
                      Text(
                        'Create a world with the button below, or seed the '
                        'presets in Settings → Advanced — they appear here under '
                        'your name.',
                        style: Theme.of(context).textTheme.bodySmall,
                        textAlign: TextAlign.center,
                      ),
                    ],
                  ),
                ),
              ),
              Positioned(
                right: 16,
                bottom: 16,
                child: FloatingActionButton.extended(
                  onPressed: () => _openNewWorldBuilder(context, authorUid),
                  icon: const Icon(Icons.add),
                  label: const Text('New world'),
                ),
              ),
            ],
          );
        }
        return Stack(
          children: [
            ListView.separated(
              padding: const EdgeInsets.all(16),
              itemCount: items.length,
              separatorBuilder: (_, __) => const SizedBox(height: 12),
              itemBuilder: (context, i) => WorldListCard(
                world: items[i],
                currentUserUid: authorUid,
              ),
            ),
            Positioned(
              right: 16,
              bottom: 16,
              child: FloatingActionButton.extended(
                onPressed: () => _openNewWorldBuilder(context, authorUid),
                icon: const Icon(Icons.add),
                label: const Text('New world'),
              ),
            ),
          ],
        );
      },
    );
  }
}
