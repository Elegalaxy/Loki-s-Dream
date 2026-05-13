import 'package:flutter/material.dart';

import '../models/session.dart';

/// Renders the narrative text for the current scene plus HP/turn/location
/// chips, status-effect chips, and an optional wildcard banner.
class SceneView extends StatelessWidget {
  const SceneView({super.key, required this.session});

  final Session session;

  @override
  Widget build(BuildContext context) {
    final scene = session.currentScene;
    final theme = Theme.of(context);
    final hp = session.playerState.health;

    return SingleChildScrollView(
      padding: const EdgeInsets.all(20),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              Chip(label: Text('Turn ${session.currentTurn}')),
              const SizedBox(width: 8),
              _HpChip(hp: hp),
              const SizedBox(width: 8),
              Flexible(
                child: Chip(
                  label: Text(
                    session.playerState.location,
                    overflow: TextOverflow.ellipsis,
                  ),
                ),
              ),
            ],
          ),
          if (session.playerState.statusEffects.isNotEmpty) ...[
            const SizedBox(height: 8),
            Wrap(
              spacing: 6,
              runSpacing: 6,
              children: [
                for (final eff in session.playerState.statusEffects)
                  Tooltip(
                    message: '${eff.severity.name} • ${eff.turnsRemaining} turns left',
                    child: Chip(
                      visualDensity: VisualDensity.compact,
                      backgroundColor:
                          theme.colorScheme.errorContainer.withValues(alpha: 0.4),
                      label: Text(eff.type),
                    ),
                  ),
              ],
            ),
          ],
          if (scene.lastWildcard != null) ...[
            const SizedBox(height: 16),
            _WildcardBanner(event: scene.lastWildcard!),
          ],
          const SizedBox(height: 20),
          AnimatedSwitcher(
            duration: const Duration(milliseconds: 400),
            child: Text(
              scene.narrativeText,
              key: ValueKey<int>(session.currentTurn),
              style: theme.textTheme.bodyLarge?.copyWith(height: 1.5),
            ),
          ),
          if (scene.rejectionReason != null) ...[
            const SizedBox(height: 16),
            Text(
              scene.rejectionReason!,
              style: theme.textTheme.bodyMedium?.copyWith(
                color: Colors.redAccent,
                fontStyle: FontStyle.italic,
              ),
            ),
          ],
        ],
      ),
    );
  }
}

class _HpChip extends StatelessWidget {
  const _HpChip({required this.hp});

  final int hp;

  Color _color(BuildContext context) {
    if (hp <= 0) return Theme.of(context).colorScheme.error;
    if (hp < 30) return Colors.redAccent;
    if (hp < 60) return Colors.amber;
    return Colors.greenAccent.shade400;
  }

  @override
  Widget build(BuildContext context) {
    final color = _color(context);
    return Chip(
      avatar: Icon(Icons.favorite, size: 16, color: color),
      label: Text('HP $hp'),
      side: BorderSide(color: color, width: 1.2),
    );
  }
}

class _WildcardBanner extends StatelessWidget {
  const _WildcardBanner({required this.event});

  final WildcardEvent event;

  ({Color accent, IconData icon, String prefix}) _styleFor(WildcardTone tone) {
    switch (tone) {
      case WildcardTone.positive:
        return (
          accent: Colors.greenAccent.shade400,
          icon: Icons.auto_awesome,
          prefix: 'Boon',
        );
      case WildcardTone.negative:
        return (
          accent: Colors.redAccent,
          icon: Icons.bolt,
          prefix: 'Catastrophe',
        );
      case WildcardTone.neutral:
        return (
          accent: Colors.amberAccent.shade400,
          icon: Icons.auto_awesome,
          prefix: 'Wildcard',
        );
    }
  }

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final style = _styleFor(event.tone);
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 10),
      decoration: BoxDecoration(
        color: style.accent.withValues(alpha: 0.15),
        borderRadius: BorderRadius.circular(8),
        border: Border.all(color: style.accent, width: 1),
      ),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Icon(style.icon, color: style.accent, size: 18),
          const SizedBox(width: 8),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  '${style.prefix}: ${event.label}',
                  style: theme.textTheme.titleSmall?.copyWith(
                    color: style.accent,
                  ),
                ),
                const SizedBox(height: 2),
                Text(event.summary, style: theme.textTheme.bodySmall),
              ],
            ),
          ),
        ],
      ),
    );
  }
}
