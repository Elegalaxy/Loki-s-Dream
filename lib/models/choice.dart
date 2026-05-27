/// Strategic archetype catalog for pre-set choices.
/// See PRD Section 5.1 for selection rules (anchors, contextual fill, tone bias).
library;

import 'package:flutter/foundation.dart';

/// Matches archetype-label suffixes that some LLMs (notably local Ollama
/// models) leak into the `text` field even though the prompt forbids it, e.g.
///   "Look around, archetype: cautious"
///   "Press Alex for more info (archetype: aggressive)"
/// Anchored to end-of-string so legitimate prose like "Use the archetype:
/// aggressive trait" is NOT stripped.
final RegExp _archetypeSuffixPattern = RegExp(
  r'(?:[\s,(\[]*archetype\s*:\s*[A-Za-z_]+[\s)\]]*)+$',
  caseSensitive: false,
);

/// Strips trailing archetype-label suffixes the LLM accidentally appends to
/// choice text. Used by [Choice.fromAny], [StoryEngineParse.parseChoices],
/// and [SessionProvider] when building recent-history payloads, so the LLM
/// never sees its own polluted output echoed back as a "this is the format"
/// signal. See PRD §5.1.
String stripArchetypeLabel(String input) {
  final cleaned = input.replaceAll(_archetypeSuffixPattern, '');
  return cleaned.trim();
}

enum ChoiceArchetype {
  aggressive('direct force, combat, confrontation'),
  cautious('defend, retreat, observe, minimize risk'),
  strategic('plan, prepare, gather information first'),
  creative('unconventional, lateral, surprising solution'),
  greedy('loot, exploit, self-interest'),
  gambit('high-risk high-reward bold move'),
  stealthy('sneak, bypass, deceive, ambush'),
  diplomatic('talk, negotiate, persuade'),
  exploratory('investigate, search, examine surroundings');

  const ChoiceArchetype(this.description);

  /// Short LLM-facing description used to build the archetype catalog block
  /// in [Prompts]. Single source of truth: edit here, prompts update on the
  /// next run.
  final String description;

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
///
/// `isCatastrophic` is a sub-tier of [DangerLevel.lethal] used only by the
/// Story Engine prompt to pick survival-reward magnitude (see PRD §5 and §11.3).
/// It is invisible under `lethalWarning: none|subtle`; under `explicit` it
/// changes the confirmation dialog wording.
class Choice {
  final String text;
  final ChoiceArchetype? archetype;
  final DangerLevel dangerLevel;
  final bool isCatastrophic;

  const Choice({
    required this.text,
    this.archetype,
    this.dangerLevel = DangerLevel.normal,
    this.isCatastrophic = false,
  });

  /// Backward-compatible parser: accepts either a plain string (legacy) or a
  /// `{ text, archetype, danger_level, is_catastrophic }` map (new schema).
  /// Old saves without `is_catastrophic` simply default to `false`.
  factory Choice.fromAny(Object? raw) {
    if (raw is String) return Choice(text: stripArchetypeLabel(raw));
    if (raw is Map) {
      final m = raw.cast<String, dynamic>();
      final danger = _dangerFromString(m['danger_level'] as String?);
      final catastrophic =
          (m['is_catastrophic'] as bool?) ?? false;
      if (catastrophic && danger == DangerLevel.lethal) {
        debugPrint(
          '[Choice.fromAny] catastrophic lethal choice loaded: "${m['text']}"',
        );
      }
      return Choice(
        text: stripArchetypeLabel((m['text'] as String?) ?? ''),
        archetype: ChoiceArchetype.fromString(m['archetype'] as String?),
        dangerLevel: danger,
        isCatastrophic: catastrophic && danger == DangerLevel.lethal,
      );
    }
    return const Choice(text: '');
  }

  Map<String, dynamic> toMap() => {
        'text': text,
        if (archetype != null) 'archetype': archetype!.name,
        'danger_level': dangerLevel.name,
        if (isCatastrophic) 'is_catastrophic': true,
      };
}
