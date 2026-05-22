import 'dart:convert';

import 'package:flutter/foundation.dart';

import '../models/choice.dart';
import '../models/session.dart' show WildcardEvent;
import '../models/status_effect.dart';
import '../models/story_engine_result.dart';

/// Parses story-engine and resurrection JSON text into typed results.
/// Shared by [GeminiService] and [OllamaService].
class StoryEngineParse {
  static StoryTurnResult storyTurnFromRaw(String raw) {
    if (raw.isEmpty) {
      throw const FormatException('Empty response from Gemini');
    }

    final Map<String, dynamic> parsed;
    try {
      parsed = (json.decode(raw) as Map).cast<String, dynamic>();
    } catch (e) {
      throw FormatException('Gemini response was not valid JSON: $e');
    }

    final narrative = parsed['narrative_text'];
    final stateMap = parsed['updated_state'];
    final rawChoices = parsed['next_choices'];
    final damageDelta = (parsed['damage_delta'] as num?)?.toInt() ?? 0;

    if (narrative is! String ||
        stateMap is! Map ||
        rawChoices is! List ||
        rawChoices.length < 3 ||
        rawChoices.length > 5) {
      throw const FormatException(
        'Gemini response missing required fields or wrong choice count (3-5).',
      );
    }

    final state = stateMap.cast<String, dynamic>();
    final health = (state['health'] as num?)?.toInt() ?? 100;
    final inventory =
        (state['inventory'] as List?)?.cast<String>() ?? const <String>[];
    final location = (state['location'] as String?) ?? 'Unknown';
    final statusEffects = ((state['status_effects'] as List?) ?? const [])
        .cast<Map>()
        .map((m) => StatusEffect.fromMap(m.cast<String, dynamic>()))
        .where((e) => e.turnsRemaining > 0)
        .toList();

    final choices = parseChoices(rawChoices);

    WildcardEvent? wildcard;
    final rawWildcard = parsed['wildcard_event'];
    if (rawWildcard is Map) {
      final m = rawWildcard.cast<String, dynamic>();
      final label = m['label'];
      final summary = m['summary'];
      if (label is String && summary is String && label.isNotEmpty) {
        wildcard = WildcardEvent.fromMap(m);
      }
    }

    return StoryTurnResult(
      narrativeText: narrative,
      health: health,
      inventory: inventory,
      location: location,
      statusEffects: statusEffects,
      damageDelta: damageDelta,
      nextChoices: choices,
      wildcardEvent: wildcard,
    );
  }

  static ResurrectionResult resurrectionFromRaw(String raw) {
    if (raw.isEmpty) {
      throw const FormatException('Empty resurrection response from Gemini');
    }

    final Map<String, dynamic> parsed;
    try {
      parsed = (json.decode(raw) as Map).cast<String, dynamic>();
    } catch (e) {
      throw FormatException('Resurrection response was not valid JSON: $e');
    }

    final narrative = parsed['narrative_text'];
    final rawChoices = parsed['next_choices'];
    if (narrative is! String || rawChoices is! List) {
      throw const FormatException('Resurrection response malformed.');
    }
    final choices = parseChoices(rawChoices);
    return ResurrectionResult(narrativeText: narrative, nextChoices: choices);
  }

  /// Shared choice parser used by both story-engine and resurrection results.
  static List<Choice> parseChoices(List<dynamic> rawChoices) {
    final choices = <Choice>[];
    final seenArchetypes = <ChoiceArchetype>{};
    for (final item in rawChoices) {
      if (item is! Map) {
        throw const FormatException(
          'Each next_choices entry must be an object with text + archetype + danger_level.',
        );
      }
      final m = item.cast<String, dynamic>();
      final text = m['text'];
      final archRaw = m['archetype'];
      if (text is! String || text.isEmpty) {
        throw const FormatException('Choice text missing or empty.');
      }
      final requestedArchetype = ChoiceArchetype.fromString(archRaw as String?);
      if (requestedArchetype == null) {
        throw FormatException(
          'Choice archetype "$archRaw" is not one of the 8 catalog values.',
        );
      }
      var archetype = requestedArchetype;
      if (!seenArchetypes.add(archetype)) {
        // Recovery path: if the model outputs duplicate archetypes, remap the
        // duplicate to the first unused catalog archetype instead of failing
        // the entire turn. This keeps gameplay moving while preserving 3-5
        // unique strategic options.
        ChoiceArchetype? replacement;
        for (final a in ChoiceArchetype.values) {
          if (!seenArchetypes.contains(a)) {
            replacement = a;
            break;
          }
        }
        if (replacement == null) {
          throw FormatException(
            'Duplicate archetype "${archetype.name}" in next_choices.',
          );
        }
        archetype = replacement;
        seenArchetypes.add(archetype);
      }
      final danger = _dangerFromString(m['danger_level'] as String?);
      final catastrophic =
          (m['is_catastrophic'] as bool?) ?? false;
      final effectiveCatastrophic =
          catastrophic && danger == DangerLevel.lethal;
      if (effectiveCatastrophic) {
        debugPrint(
          '[StoryEngineParse] catastrophic lethal choice from LLM: "$text" (archetype=${archetype.name})',
        );
      } else if (catastrophic && danger != DangerLevel.lethal) {
        debugPrint(
          '[StoryEngineParse] ignored is_catastrophic=true on non-lethal choice "$text" (danger=${danger.name})',
        );
      }
      choices.add(
        Choice(
          text: text,
          archetype: archetype,
          dangerLevel: danger,
          isCatastrophic: effectiveCatastrophic,
        ),
      );
    }
    if (choices.length < 3 || choices.length > 5) {
      throw const FormatException('Must have 3 to 5 choices.');
    }
    return choices;
  }

  static DangerLevel _dangerFromString(String? raw) {
    if (raw == null) return DangerLevel.normal;
    for (final d in DangerLevel.values) {
      if (d.name == raw) return d;
    }
    return DangerLevel.normal;
  }
}
