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
import '../widgets/new_game_dialog.dart';
import '../widgets/world_list_card.dart';
import 'game_screen.dart';
import 'library_screen.dart';
import 'settings_screen.dart';
import 'world_builder_screen.dart';

/// Global tab selector for the Home shell. Anything that pops back to the
/// home tree (e.g. Game Over overlay after a deleted world) can write here
/// to switch tabs. 0 = My worlds, 1 = Library.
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

  void _openResume(BuildContext context) {
    debugPrint('[HomeShell] Resume → GameScreen');
    Navigator.of(context).push(
      MaterialPageRoute<void>(builder: (_) => const GameScreen()),
    );
  }

  Future<void> _startNewGame(BuildContext context) async {
    final provider = context.read<SessionProvider>();
    if (!provider.bootstrapped) return;
    final session = provider.session;
    final worldRef = session?.worldRef;
    if (worldRef == null) {
      // Button should already be disabled in this state; defensive only.
      debugPrint('[HomeShell] New game ignored: no worldRef on session');
      return;
    }

    debugPrint(
      '[HomeShell] New game → resolving world ${worldRef.worldId}/${worldRef.versionId}',
    );
    final worlds = context.read<WorldService>();
    final messenger = ScaffoldMessenger.of(context);

    World? world;
    WorldVersion? version;
    try {
      world = await worlds.getWorld(worldRef.worldId);
      version = world == null
          ? null
          : await worlds.getVersion(worldRef.worldId, worldRef.versionId);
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
    final options = await NewGameDialog.show(
      context,
      initial: session!.gameOptions,
    );
    if (options == null || !context.mounted) return;

    debugPrint(
      '[HomeShell] startNewGameFromWorld world=${world.id} options=${options.toMap()}',
    );
    await provider.startNewGameFromWorld(
      world: world,
      version: version,
      options: options,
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
                      child: _selectedIndex == 0
                          ? MyWorldsBody(authorUid: uid)
                          : const LibraryBody(),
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
                      'Loading session…',
                      style: theme.textTheme.bodyMedium,
                    ),
                  ),
                ],
              );
            }
            final llmPrefs = context.watch<LlmPrefsStore>();
            final session = provider.session;
            if (session == null) {
              return Row(
                children: [
                  Expanded(
                    child: Text(
                      'No save loaded yet. Pick a world in the Library or My worlds.',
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
            final hasWorld = session.worldRef != null;
            final worldLine = session.worldRef?.title;
            final meta = StringBuffer('Turn ${session.currentTurn}')
              ..write(' · ')
              ..write(_statusPretty(session.status));
            if (session.status == SessionStatus.gameOver) {
              meta.write(' · Game over');
            }
            if (worldLine != null && worldLine.isNotEmpty) {
              meta.write(' · $worldLine');
            }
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
                                onPressed: !hasWorld ||
                                        session.status ==
                                            SessionStatus.processingAction
                                    ? null
                                    : onNewGame,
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
                        sessionModelId: session.settings.modelId,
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
