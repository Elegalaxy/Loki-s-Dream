import 'package:firebase_auth/firebase_auth.dart';
import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../models/session.dart';
import '../models/world.dart';
import '../providers/session_provider.dart';
import '../services/user_service.dart';
import '../services/world_service.dart';
import '../widgets/new_game_dialog.dart';
import '../widgets/world_list_card.dart';
import 'game_screen.dart';
import 'library_screen.dart';
import 'settings_screen.dart';
import 'world_builder_screen.dart';

Future<void> _openNewWorldBuilder(BuildContext context, String authorUid) async {
  final profile = await context.read<UserService>().getProfile(authorUid);
  if (!context.mounted) return;
  if (profile == null) {
    ScaffoldMessenger.of(context).showSnackBar(
      const SnackBar(content: Text('Complete your profile first.')),
    );
    return;
  }
  debugPrint('[HomeShell] New world → createWorld uid=$authorUid');
  final worldId =
      await context.read<WorldService>().createWorld(author: profile);
  if (!context.mounted) return;
  await Navigator.of(context).push<void>(
    MaterialPageRoute(
      builder: (_) => WorldBuilderScreen(worldId: worldId),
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

  void _openResume(BuildContext context) {
    debugPrint('[HomeShell] Resume → GameScreen');
    Navigator.of(context).push(
      MaterialPageRoute<void>(builder: (_) => const GameScreen()),
    );
  }

  Future<void> _startNewGame(BuildContext context) async {
    final provider = context.read<SessionProvider>();
    if (!provider.bootstrapped) return;
    debugPrint('[HomeShell] New game dialog');
    final options = await NewGameDialog.show(
      context,
      initial: provider.session?.gameOptions,
    );
    if (options != null && context.mounted) {
      await provider.startNewGame(options);
    }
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
                          setState(() => _selectedIndex = 0);
                          Navigator.of(context).pop();
                        },
                      ),
                      ListTile(
                        leading: const Icon(Icons.public_outlined),
                        title: const Text('Library'),
                        selected: _selectedIndex == 1,
                        onTap: () {
                          setState(() => _selectedIndex = 1);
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
                  onDestinationSelected: (i) {
                    setState(() => _selectedIndex = i);
                  },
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
                  OutlinedButton.icon(
                    onPressed: onNewGame,
                    icon: const Icon(Icons.restart_alt, size: 20),
                    label: const Text('New game'),
                  ),
                ],
              );
            }
            final worldLine = session.worldRef?.title;
            final meta = StringBuffer('Turn ${session.currentTurn}')
              ..write(' · ')
              ..write(_statusPretty(session.status));
            if (session.status == SessionStatus.gameOver) {
              meta.write(' · game over');
            }
            if (worldLine != null && worldLine.isNotEmpty) {
              meta.write(' · $worldLine');
            }
            return LayoutBuilder(
              builder: (context, c) {
                final narrow = c.maxWidth < 480;
                return Row(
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
                        OutlinedButton.icon(
                          onPressed:
                              session.status == SessionStatus.processingAction
                                  ? null
                                  : onNewGame,
                          icon: const Icon(Icons.restart_alt, size: 20),
                          label: const Text('New game'),
                        ),
                        FilledButton.tonalIcon(
                          onPressed: onResume,
                          icon: const Icon(Icons.play_arrow),
                          label: const Text('Resume'),
                        ),
                      ],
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
