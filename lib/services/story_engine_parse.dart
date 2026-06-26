import 'dart:convert';

import 'package:flutter/foundation.dart';

import '../models/choice.dart';
import '../models/power_manifest_entry.dart';
import '../models/session.dart' show WildcardEvent;
import '../models/status_effect.dart';
import '../models/story_engine_result.dart';
import 'json_repair.dart';

/// Parses story-engine and resurrection JSON text into typed results.
/// Shared by [GeminiService] and [OllamaService].
class StoryEngineParse {
  static StoryTurnResult storyTurnFromRaw(
    String raw, {
    String providerLabel = 'The AI',
  }) {
    if (raw.isEmpty) {
      throw FormatException('Empty response from $providerLabel');
    }

    final repaired = JsonRepair.repair(raw).repaired;
    final Map<String, dynamic> parsed;
    try {
      parsed = (json.decode(repaired) as Map).cast<String, dynamic>();
    } catch (e) {
      debugPrint(
        '[StoryEngineParse] $providerLabel JSON still invalid after repair: $e',
      );
      throw FormatException(
        '${kLlmMalformedJsonSentinel}$providerLabel returned malformed JSON. '
        'Try the action again.',
      );
    }

    final narrative = parsed['narrative_text'];
    final stateMap = parsed['updated_state'];
    final rawChoices = parsed['next_choices'];
    final damageDelta = (parsed['damage_delta'] as num?)?.toInt() ?? 0;

    if (narrative is! String) {
      throw const FormatException(
        'Response missing or invalid "narrative_text".',
      );
    }
    if (stateMap is! Map) {
      throw const FormatException(
        'Response missing or invalid "updated_state".',
      );
    }
    if (rawChoices is! List) {
      throw const FormatException(
        'Response missing or invalid "next_choices".',
      );
    }
    if (rawChoices.length < 3 || rawChoices.length > 5) {
      throw FormatException(
        'Response has ${rawChoices.length} choices; expected 3-5.',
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

    final powerManifest = _parsePowerManifest(parsed['power_manifest']);

    return StoryTurnResult(
      narrativeText: narrative,
      health: health,
      inventory: inventory,
      location: location,
      statusEffects: statusEffects,
      damageDelta: damageDelta,
      nextChoices: choices,
      wildcardEvent: wildcard,
      powerManifest: powerManifest,
    );
  }

  /// Defensive parse for the optional `power_manifest` field.
  ///
  /// The contract with the model is loose on purpose (free-form lines, per
  /// trait), so we just clean up obvious noise:
  /// - drop entries with empty `trait_name` or no usable lines
  /// - cap each entry's `lines` at 4 (anything beyond is the model rambling)
  /// - cap each line at 160 chars
  /// - cap the total number of entries at 6
  static List<PowerManifestEntry> _parsePowerManifest(dynamic raw) {
    if (raw is! List) return const <PowerManifestEntry>[];
    const maxEntries = 6;
    const maxLinesPerEntry = 4;
    const maxLineChars = 160;
    final out = <PowerManifestEntry>[];
    for (final item in raw) {
      if (out.length >= maxEntries) break;
      if (item is! Map) continue;
      final m = item.cast<String, dynamic>();
      final trait = (m['trait_name'] as String?)?.trim() ?? '';
      if (trait.isEmpty) continue;
      final linked = (m['linked_power_system'] as String?)?.trim() ?? '';
      final rawLines = m['lines'];
      if (rawLines is! List) continue;
      final lines = <String>[];
      for (final l in rawLines) {
        if (lines.length >= maxLinesPerEntry) break;
        if (l is! String) continue;
        final t = l.trim();
        if (t.isEmpty) continue;
        lines.add(
          t.length <= maxLineChars ? t : '${t.substring(0, maxLineChars - 1)}…',
        );
      }
      if (lines.isEmpty) continue;
      out.add(PowerManifestEntry(
        traitName: trait,
        linkedPowerSystem: linked,
        lines: lines,
      ));
    }
    debugPrint(
      '[StoryEngineParse] parsed power_manifest entries=${out.length}',
    );
    return out;
  }

  static ResurrectionResult resurrectionFromRaw(
    String raw, {
    String providerLabel = 'The AI',
  }) {
    if (raw.isEmpty) {
      throw FormatException('Empty resurrection response from $providerLabel');
    }

    final repaired = JsonRepair.repair(raw).repaired;
    final Map<String, dynamic> parsed;
    try {
      parsed = (json.decode(repaired) as Map).cast<String, dynamic>();
    } catch (e) {
      debugPrint(
        '[StoryEngineParse] $providerLabel resurrection JSON still invalid '
        'after repair: $e',
      );
      throw FormatException(
        '${kLlmMalformedJsonSentinel}$providerLabel returned malformed JSON '
        'for resurrection. Try the action again.',
      );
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
      final rawText = m['text'];
      final archRaw = m['archetype'];
      if (rawText is! String || rawText.isEmpty) {
        throw const FormatException('Choice text missing or empty.');
      }
      final text = stripArchetypeLabel(rawText);
      if (text != rawText) {
        debugPrint(
          '[StoryEngineParse] stripped archetype label from text: '
          '"$rawText" -> "$text"',
        );
      }
      if (text.isEmpty) {
        throw const FormatException(
          'Choice text was only an archetype label, nothing actionable.',
        );
      }
      final requestedArchetype = ChoiceArchetype.fromString(archRaw as String?);
      if (requestedArchetype == null) {
        throw FormatException(
          'Choice archetype "$archRaw" is not one of the '
          '${ChoiceArchetype.values.length} catalog values.',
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
    debugPrint(
      '[StoryEngineParse] LLM next_choices archetypes: '
      '${choices.map((c) => c.archetype?.name).toList()}',
    );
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
