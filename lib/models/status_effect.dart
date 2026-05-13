/// Status effects attached to the player (e.g., bleeding, poisoned, scarred).
/// See PRD Section 13.
library;

enum EffectSeverity { mild, moderate, severe }

EffectSeverity _severityFromString(String? raw) {
  if (raw == null) return EffectSeverity.mild;
  for (final s in EffectSeverity.values) {
    if (s.name == raw) return s;
  }
  return EffectSeverity.mild;
}

class StatusEffect {
  final String type;
  final EffectSeverity severity;
  final int turnsRemaining;

  const StatusEffect({
    required this.type,
    required this.severity,
    required this.turnsRemaining,
  });

  factory StatusEffect.fromMap(Map<String, dynamic> map) {
    return StatusEffect(
      type: (map['type'] as String?) ?? 'unknown',
      severity: _severityFromString(map['severity'] as String?),
      turnsRemaining: (map['turns_remaining'] as num?)?.toInt() ?? 0,
    );
  }

  Map<String, dynamic> toMap() => {
        'type': type,
        'severity': severity.name,
        'turns_remaining': turnsRemaining,
      };
}
