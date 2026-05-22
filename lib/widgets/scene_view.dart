import 'package:flutter/material.dart';

import '../models/player_grant.dart';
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
                    message:
                        '${_capFirst(eff.severity.name)} • ${eff.turnsRemaining} turns left',
                    child: Chip(
                      visualDensity: VisualDensity.compact,
                      backgroundColor:
                          theme.colorScheme.errorContainer.withValues(alpha: 0.4),
                      label: Text(_capFirst(eff.type)),
                    ),
                  ),
              ],
            ),
          ],
          if (session.playerState.traits.isNotEmpty) ...[
            const SizedBox(height: 8),
            Wrap(
              spacing: 6,
              runSpacing: 6,
              children: [
                for (final t in session.playerState.traits)
                  Tooltip(
                    message: _traitTooltip(t),
                    child: Chip(
                      visualDensity: VisualDensity.compact,
                      avatar: Icon(
                        Icons.auto_awesome,
                        size: 14,
                        color: theme.colorScheme.primary,
                      ),
                      backgroundColor: theme.colorScheme.primaryContainer
                          .withValues(alpha: 0.45),
                      label: Text(
                        t.name.trim().isEmpty ? '(unnamed)' : t.name.trim(),
                      ),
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
              _capFirst(scene.narrativeText),
              key: ValueKey<int>(session.currentTurn),
              style: theme.textTheme.bodyLarge?.copyWith(height: 1.5),
            ),
          ),
          if (scene.rejectionReason != null) ...[
            const SizedBox(height: 16),
            Text(
              _capFirst(scene.rejectionReason!),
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

/// Builds the hover/long-press tooltip for a trait chip. Shows the linked
/// power system, tier, description, and limits if present.
String _traitTooltip(PlayerGrant t) {
  final lines = <String>[];
  final tags = <String>[
    if (t.linkedPowerSystem.trim().isNotEmpty) t.linkedPowerSystem.trim(),
    if (t.tier.trim().isNotEmpty) t.tier.trim(),
  ];
  if (tags.isNotEmpty) lines.add(tags.join(' • '));
  if (t.description.trim().isNotEmpty) lines.add(t.description.trim());
  if (t.limits.trim().isNotEmpty) lines.add('Limit: ${t.limits.trim()}');
  return lines.isEmpty ? (t.name.trim().isEmpty ? '(unnamed grant)' : t.name) : lines.join('\n');
}

/// Upper-cases the first character if it is a lowercase letter. Leaves the
/// string untouched when it's empty, already uppercase, or starts with a
/// non-letter (quotes, punctuation, digits). Used as a safety net for prose
/// returned by the LLM that should always read like a sentence.
String _capFirst(String s) {
  if (s.isEmpty) return s;
  final first = s[0];
  final upper = first.toUpperCase();
  if (first == upper) return s;
  return upper + s.substring(1);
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
                  '${style.prefix}: ${_capFirst(event.label)}',
                  style: theme.textTheme.titleSmall?.copyWith(
                    color: style.accent,
                  ),
                ),
                const SizedBox(height: 2),
                Text(_capFirst(event.summary), style: theme.textTheme.bodySmall),
              ],
            ),
          ),
        ],
      ),
    );
  }
}
