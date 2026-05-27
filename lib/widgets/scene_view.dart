import 'package:flutter/material.dart';

import '../models/player_grant.dart';
import '../models/power_manifest_entry.dart';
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
          if (scene.powerManifest.isNotEmpty) ...[
            const SizedBox(height: 12),
            _PowerStateSection(
              entries: scene.powerManifest,
              traits: session.playerState.traits,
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

/// Vertical stack of one card per active trait that surfaced something
/// concrete this turn. Rendered between the trait chips and the wildcard /
/// narrative so the player sees "what my powers are doing right now" before
/// reading the prose. Empty when the LLM omitted the field for this turn.
class _PowerStateSection extends StatelessWidget {
  const _PowerStateSection({required this.entries, required this.traits});

  final List<PowerManifestEntry> entries;
  final List<PlayerGrant> traits;

  @override
  Widget build(BuildContext context) {
    final showToggles = entries.length > 1;
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        for (int i = 0; i < entries.length; i++) ...[
          if (i > 0) const SizedBox(height: 6),
          _PowerStateCard(
            entry: entries[i],
            matchingTrait: _findMatchingTrait(entries[i].traitName, traits),
            allowCollapse: showToggles,
          ),
        ],
      ],
    );
  }
}

/// Looks up the active [PlayerGrant] whose name matches the manifest entry
/// (case-insensitive, whitespace-trimmed). Returns null when the LLM emitted
/// a trait_name that doesn't correspond to an active grant — the UI then
/// hides the info icon / disables the tap-for-details popover.
PlayerGrant? _findMatchingTrait(String name, List<PlayerGrant> traits) {
  final n = name.trim().toLowerCase();
  if (n.isEmpty) return null;
  for (final t in traits) {
    if (t.name.trim().toLowerCase() == n) return t;
  }
  return null;
}

class _PowerStateCard extends StatefulWidget {
  const _PowerStateCard({
    required this.entry,
    required this.matchingTrait,
    required this.allowCollapse,
  });

  final PowerManifestEntry entry;
  final PlayerGrant? matchingTrait;
  final bool allowCollapse;

  @override
  State<_PowerStateCard> createState() => _PowerStateCardState();
}

class _PowerStateCardState extends State<_PowerStateCard> {
  // Per user spec: when only 1 entry, no collapse UI; when >1, each card
  // has its own chevron and defaults expanded.
  bool _expanded = true;

  void _showTraitDetails() {
    final t = widget.matchingTrait;
    if (t == null) return;
    showDialog<void>(
      context: context,
      builder: (ctx) {
        final theme = Theme.of(ctx);
        final tags = <String>[
          if (t.linkedPowerSystem.trim().isNotEmpty) t.linkedPowerSystem.trim(),
          if (t.tier.trim().isNotEmpty) t.tier.trim(),
        ];
        return AlertDialog(
          title: Text(t.name.trim().isEmpty ? '(unnamed grant)' : t.name.trim()),
          content: SingleChildScrollView(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              mainAxisSize: MainAxisSize.min,
              children: [
                if (tags.isNotEmpty)
                  Text(tags.join(' • '), style: theme.textTheme.labelLarge),
                if (t.description.trim().isNotEmpty) ...[
                  const SizedBox(height: 8),
                  Text(t.description.trim()),
                ],
                if (t.limits.trim().isNotEmpty) ...[
                  const SizedBox(height: 8),
                  Text(
                    'Limit: ${t.limits.trim()}',
                    style: theme.textTheme.bodySmall
                        ?.copyWith(fontStyle: FontStyle.italic),
                  ),
                ],
              ],
            ),
          ),
          actions: [
            TextButton(
              onPressed: () => Navigator.of(ctx).pop(),
              child: const Text('Close'),
            ),
          ],
        );
      },
    );
  }

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final accent = theme.colorScheme.primary;
    final icon = _iconForPowerSystem(widget.entry.linkedPowerSystem);
    final hasDetails = widget.matchingTrait != null;

    return Material(
      color: theme.colorScheme.surfaceContainerHighest.withValues(alpha: 0.55),
      borderRadius: BorderRadius.circular(8),
      child: InkWell(
        onTap: hasDetails ? _showTraitDetails : null,
        borderRadius: BorderRadius.circular(8),
        child: Container(
          padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 10),
          decoration: BoxDecoration(
            borderRadius: BorderRadius.circular(8),
            border: Border.all(
              color: accent.withValues(alpha: 0.35),
              width: 1,
            ),
          ),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Row(
                children: [
                  Icon(icon, size: 16, color: accent),
                  const SizedBox(width: 8),
                  Expanded(
                    child: Text(
                      _capFirst(widget.entry.traitName),
                      style: theme.textTheme.labelLarge?.copyWith(
                        color: accent,
                        fontWeight: FontWeight.w600,
                      ),
                    ),
                  ),
                  if (hasDetails)
                    Padding(
                      padding: const EdgeInsets.only(left: 4),
                      child: Icon(
                        Icons.info_outline,
                        size: 14,
                        color: accent.withValues(alpha: 0.7),
                      ),
                    ),
                  if (widget.allowCollapse)
                    IconButton(
                      visualDensity: VisualDensity.compact,
                      padding: EdgeInsets.zero,
                      constraints: const BoxConstraints(
                        minWidth: 28,
                        minHeight: 28,
                      ),
                      iconSize: 18,
                      tooltip: _expanded ? 'Collapse' : 'Expand',
                      icon: Icon(
                        _expanded ? Icons.expand_less : Icons.expand_more,
                      ),
                      onPressed: () =>
                          setState(() => _expanded = !_expanded),
                    ),
                ],
              ),
              if (_expanded) ...[
                const SizedBox(height: 6),
                for (final line in widget.entry.lines)
                  Padding(
                    padding: const EdgeInsets.only(top: 2),
                    child: Row(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Padding(
                          padding: const EdgeInsets.only(top: 6),
                          child: Container(
                            width: 4,
                            height: 4,
                            decoration: BoxDecoration(
                              color: accent.withValues(alpha: 0.6),
                              shape: BoxShape.circle,
                            ),
                          ),
                        ),
                        const SizedBox(width: 8),
                        Expanded(
                          child: Text(
                            line,
                            style: theme.textTheme.bodySmall
                                ?.copyWith(height: 1.35),
                          ),
                        ),
                      ],
                    ),
                  ),
              ],
            ],
          ),
        ),
      ),
    );
  }
}

/// Heuristic icon picker for a power-system label. Keyword-based — the
/// player's authored power systems can name themselves anything, so we look
/// for common flavor cues. Falls back to a generic spark for unlinked or
/// unrecognized systems.
IconData _iconForPowerSystem(String linked) {
  final s = linked.toLowerCase();
  if (s.isEmpty) return Icons.auto_awesome;
  if (s.contains('system') ||
      s.contains('interface') ||
      s.contains('overlay') ||
      s.contains('hud') ||
      s.contains('menu')) {
    return Icons.dashboard_outlined;
  }
  if (s.contains('eye') ||
      s.contains('sight') ||
      s.contains('vision') ||
      s.contains('seer')) {
    return Icons.visibility_outlined;
  }
  if (s.contains('fire') || s.contains('pyro') || s.contains('flame')) {
    return Icons.local_fire_department_outlined;
  }
  if (s.contains('ice') || s.contains('frost') || s.contains('cryo')) {
    return Icons.ac_unit;
  }
  if (s.contains('psionic') ||
      s.contains('psychic') ||
      s.contains('mind') ||
      s.contains('telepath') ||
      s.contains('empath')) {
    return Icons.psychology_outlined;
  }
  if (s.contains('mana') ||
      s.contains('magic') ||
      s.contains('spell') ||
      s.contains('arcane') ||
      s.contains('wizard') ||
      s.contains('sorcery')) {
    return Icons.auto_fix_high;
  }
  if (s.contains('ki') ||
      s.contains('qi') ||
      s.contains('chi') ||
      s.contains('nen') ||
      s.contains('energy') ||
      s.contains('aura')) {
    return Icons.bolt;
  }
  if (s.contains('bond') ||
      s.contains('familiar') ||
      s.contains('spirit') ||
      s.contains('summon') ||
      s.contains('beast') ||
      s.contains('pet')) {
    return Icons.pets_outlined;
  }
  if (s.contains('shadow') || s.contains('dark') || s.contains('void')) {
    return Icons.dark_mode_outlined;
  }
  if (s.contains('light') || s.contains('holy') || s.contains('divine')) {
    return Icons.light_mode_outlined;
  }
  if (s.contains('skill') || s.contains('craft') || s.contains('trade')) {
    return Icons.handyman_outlined;
  }
  return Icons.auto_awesome;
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
