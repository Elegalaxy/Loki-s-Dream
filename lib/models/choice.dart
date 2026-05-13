/// Strategic archetype catalog for pre-set choices.
/// See PRD Section 5.1 for selection rules (anchors, contextual fill, tone bias).
library;

enum ChoiceArchetype {
  aggressive,
  cautious,
  strategic,
  creative,
  greedy,
  gambit,
  stealthy,
  diplomatic;

  static ChoiceArchetype? fromString(String? raw) {
    if (raw == null) return null;
    for (final a in values) {
      if (a.name == raw) return a;
    }
    return null;
  }
}

/// How dangerous Gemini believes a particular choice is.
/// See PRD Section 11.3 for UI behavior under each lethal-warning setting.
enum DangerLevel { normal, risky, lethal }

DangerLevel _dangerFromString(String? raw) {
  if (raw == null) return DangerLevel.normal;
  for (final d in DangerLevel.values) {
    if (d.name == raw) return d;
  }
  return DangerLevel.normal;
}

/// A single pre-set choice presented to the player.
/// `archetype` may be null when reading legacy `List<String>` Firestore data.
class Choice {
  final String text;
  final ChoiceArchetype? archetype;
  final DangerLevel dangerLevel;

  const Choice({
    required this.text,
    this.archetype,
    this.dangerLevel = DangerLevel.normal,
  });

  /// Backward-compatible parser: accepts either a plain string (legacy) or a
  /// `{ text, archetype, danger_level }` map (new schema).
  factory Choice.fromAny(Object? raw) {
    if (raw is String) return Choice(text: raw);
    if (raw is Map) {
      final m = raw.cast<String, dynamic>();
      return Choice(
        text: (m['text'] as String?) ?? '',
        archetype: ChoiceArchetype.fromString(m['archetype'] as String?),
        dangerLevel: _dangerFromString(m['danger_level'] as String?),
      );
    }
    return const Choice(text: '');
  }

  Map<String, dynamic> toMap() => {
        'text': text,
        if (archetype != null) 'archetype': archetype!.name,
        'danger_level': dangerLevel.name,
      };
}
