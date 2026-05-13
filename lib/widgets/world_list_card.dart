import 'package:flutter/material.dart';

import '../models/world.dart';
import '../screens/world_builder_screen.dart';
import '../screens/world_detail_screen.dart';

/// Tappable summary card for a world in list views (Library, My Worlds).
class WorldListCard extends StatelessWidget {
  const WorldListCard({
    super.key,
    required this.world,
    this.currentUserUid,
  });

  final World world;
  final String? currentUserUid;

  bool get _canEdit =>
      currentUserUid != null &&
      currentUserUid == world.authorUid &&
      !world.isPreset;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    return Card(
      child: InkWell(
        borderRadius: BorderRadius.circular(12),
        onTap: () {
          Navigator.of(context).push(
            MaterialPageRoute(
              builder: (_) => WorldDetailScreen(worldId: world.id),
            ),
          );
        },
        child: Padding(
          padding: const EdgeInsets.all(16),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Row(
                children: [
                  Expanded(
                    child: Text(
                      world.title,
                      style: theme.textTheme.titleMedium,
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                    ),
                  ),
                  if (_canEdit)
                    IconButton(
                      tooltip: 'Edit in world builder',
                      icon: const Icon(Icons.edit_outlined, size: 22),
                      onPressed: () {
                        Navigator.of(context).push(
                          MaterialPageRoute<void>(
                            builder: (_) =>
                                WorldBuilderScreen(worldId: world.id),
                          ),
                        );
                      },
                    ),
                  if (world.visibility != WorldVisibility.public)
                    Padding(
                      padding: const EdgeInsets.only(right: 6),
                      child: _VisibilityChip(visibility: world.visibility),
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
              const SizedBox(height: 4),
              Text(
                'by @${world.authorHandle}',
                style: theme.textTheme.bodySmall,
              ),
              const SizedBox(height: 8),
              Text(
                world.shortDescription,
                style: theme.textTheme.bodyMedium,
                maxLines: 3,
                overflow: TextOverflow.ellipsis,
              ),
              const SizedBox(height: 10),
              Wrap(
                spacing: 6,
                runSpacing: 4,
                children: [
                  for (final tag in world.tagCategories)
                    WorldTagChip(label: tag, isCategory: true),
                  for (final tag in world.detailTags)
                    WorldTagChip(label: tag, isCategory: false),
                ],
              ),
            ],
          ),
        ),
      ),
    );
  }
}

class _VisibilityChip extends StatelessWidget {
  const _VisibilityChip({required this.visibility});

  final WorldVisibility visibility;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final label = switch (visibility) {
      WorldVisibility.private => 'PRIVATE',
      WorldVisibility.unlisted => 'UNLISTED',
      WorldVisibility.public => '',
    };
    if (label.isEmpty) return const SizedBox.shrink();
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 6, vertical: 2),
      decoration: BoxDecoration(
        color: theme.colorScheme.surfaceContainerHighest,
        borderRadius: BorderRadius.circular(8),
      ),
      child: Text(
        label,
        style: theme.textTheme.labelSmall,
      ),
    );
  }
}

class WorldTagChip extends StatelessWidget {
  const WorldTagChip({super.key, required this.label, required this.isCategory});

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
