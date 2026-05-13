import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../models/world.dart';
import '../services/world_service.dart';
import '../widgets/world_list_card.dart';

/// Library screen — lists public worlds (PRD §10).
///
/// Stage 4 scope: no filters, no sort beyond newest-first, no counters yet.
/// Empty state is informational only; seeding lives in Settings → Advanced.
class LibraryScreen extends StatelessWidget {
  const LibraryScreen({super.key});

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: const Text('Library')),
      body: const LibraryBody(),
    );
  }
}

/// Public library list (embedded in [HomeShell] or full-page via [LibraryScreen]).
class LibraryBody extends StatelessWidget {
  const LibraryBody({super.key});

  @override
  Widget build(BuildContext context) {
    final worlds = context.read<WorldService>();
    return StreamBuilder<List<World>>(
      stream: worlds.watchPublicWorlds(),
      builder: (context, snap) {
        if (snap.connectionState == ConnectionState.waiting) {
          return const Center(child: CircularProgressIndicator());
        }
        if (snap.hasError) {
          return Center(
            child: Padding(
              padding: const EdgeInsets.all(24),
              child: Text(
                'Could not load worlds:\n${snap.error}',
                textAlign: TextAlign.center,
                style: Theme.of(context).textTheme.bodyMedium?.copyWith(
                      color: Theme.of(context).colorScheme.error,
                    ),
              ),
            ),
          );
        }
        final items = snap.data ?? const <World>[];
        if (items.isEmpty) {
          return const _LibraryEmptyState();
        }
        return ListView.separated(
          padding: const EdgeInsets.all(16),
          itemCount: items.length,
          separatorBuilder: (_, __) => const SizedBox(height: 12),
          itemBuilder: (context, i) => WorldListCard(world: items[i]),
        );
      },
    );
  }
}

class _LibraryEmptyState extends StatelessWidget {
  const _LibraryEmptyState();

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    return Center(
      child: Padding(
        padding: const EdgeInsets.all(32),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            Icon(Icons.library_books_outlined,
                size: 56, color: theme.colorScheme.primary),
            const SizedBox(height: 16),
            Text(
              'No worlds yet.',
              style: theme.textTheme.titleMedium,
              textAlign: TextAlign.center,
            ),
            const SizedBox(height: 4),
            Text(
              'Open Settings → Advanced to seed the five default preset worlds, '
              'or wait until a publisher shares one publicly.',
              style: theme.textTheme.bodySmall,
              textAlign: TextAlign.center,
            ),
          ],
        ),
      ),
    );
  }
}
