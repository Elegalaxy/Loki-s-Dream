import 'choice.dart';
import 'session.dart' show WildcardEvent;
import 'status_effect.dart';

/// Result of a single Story Engine call, parsed and validated from JSON.
class StoryTurnResult {
  final String narrativeText;
  final int health;
  final List<String> inventory;
  final String location;
  final List<StatusEffect> statusEffects;
  final int damageDelta;
  final List<Choice> nextChoices;
  final WildcardEvent? wildcardEvent;

  const StoryTurnResult({
    required this.narrativeText,
    required this.health,
    required this.inventory,
    required this.location,
    required this.statusEffects,
    required this.damageDelta,
    required this.nextChoices,
    required this.wildcardEvent,
  });
}

/// Result of the Resurrection call (PRD §12.3). Narrative + next choices only.
class ResurrectionResult {
  final String narrativeText;
  final List<Choice> nextChoices;

  const ResurrectionResult({
    required this.narrativeText,
    required this.nextChoices,
  });
}
