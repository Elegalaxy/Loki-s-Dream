import 'dart:convert';

import 'package:flutter/foundation.dart';
import 'package:google_generative_ai/google_generative_ai.dart';

import '../config/env.dart';
import '../config/prompts.dart';
import '../models/choice.dart';
import '../models/session.dart';
import '../models/status_effect.dart';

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

class GeminiService {
  final Map<String, GenerativeModel> _modelCache = {};

  GenerativeModel _modelFor(String modelId, String systemPrompt) {
    final cacheKey = '$modelId::${systemPrompt.hashCode}';
    return _modelCache.putIfAbsent(
      cacheKey,
      () => GenerativeModel(
        model: modelId,
        apiKey: Env.geminiApiKey,
        systemInstruction: Content.system(systemPrompt),
        generationConfig: GenerationConfig(
          responseMimeType: 'application/json',
          temperature: 0.9,
        ),
      ),
    );
  }

  /// Calls the Story Engine and returns a validated turn result.
  Future<StoryTurnResult> generateNextTurn({
    required String modelId,
    required String action,
    String? actionArchetype,
    required String difficulty,
    required Map<String, dynamic> playerState,
    required List<Map<String, dynamic>> recentHistory,
    List<String> worldTone = const <String>[],
    List<String> worldThemes = const <String>[],
  }) async {
    final userPrompt = Prompts.buildStoryUserPrompt(
      action: action,
      actionArchetype: actionArchetype,
      playerState: playerState,
      recentHistory: recentHistory,
      difficulty: difficulty,
      worldTone: worldTone,
      worldThemes: worldThemes,
    );
    debugPrint(
      '[GeminiService] >>> model=$modelId difficulty=$difficulty Sending story prompt:\n$userPrompt',
    );

    final response = await _modelFor(modelId, Prompts.storySystemPrompt)
        .generateContent([Content.text(userPrompt)]);
    final raw = response.text ?? '';
    debugPrint('[GeminiService] <<< Raw response:\n$raw');

    if (raw.isEmpty) {
      throw const FormatException('Empty response from Gemini');
    }

    final Map<String, dynamic> parsed;
    try {
      parsed = json.decode(raw) as Map<String, dynamic>;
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

    final choices = _parseChoices(rawChoices);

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

  /// Calls the Resurrection prompt (PRD §12.3).
  Future<ResurrectionResult> generateResurrection({
    required String modelId,
    required Map<String, dynamic> lastSceneSummary,
    required Map<String, dynamic> postPenaltyPlayerState,
  }) async {
    final userPrompt = Prompts.buildResurrectionUserPrompt(
      lastSceneSummary: lastSceneSummary,
      postPenaltyPlayerState: postPenaltyPlayerState,
    );
    debugPrint('[GeminiService] >>> Resurrection prompt:\n$userPrompt');

    final response = await _modelFor(modelId, Prompts.resurrectionSystemPrompt)
        .generateContent([Content.text(userPrompt)]);
    final raw = response.text ?? '';
    debugPrint('[GeminiService] <<< Resurrection raw response:\n$raw');

    if (raw.isEmpty) {
      throw const FormatException('Empty resurrection response from Gemini');
    }

    final Map<String, dynamic> parsed;
    try {
      parsed = json.decode(raw) as Map<String, dynamic>;
    } catch (e) {
      throw FormatException('Resurrection response was not valid JSON: $e');
    }

    final narrative = parsed['narrative_text'];
    final rawChoices = parsed['next_choices'];
    if (narrative is! String || rawChoices is! List) {
      throw const FormatException('Resurrection response malformed.');
    }
    final choices = _parseChoices(rawChoices);
    return ResurrectionResult(narrativeText: narrative, nextChoices: choices);
  }

  /// Shared choice parser used by both story-engine and resurrection results.
  List<Choice> _parseChoices(List<dynamic> rawChoices) {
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
      final archetype = ChoiceArchetype.fromString(archRaw as String?);
      if (archetype == null) {
        throw FormatException(
          'Choice archetype "$archRaw" is not one of the 8 catalog values.',
        );
      }
      if (!seenArchetypes.add(archetype)) {
        throw FormatException(
          'Duplicate archetype "${archetype.name}" in next_choices.',
        );
      }
      choices.add(Choice.fromAny(m));
    }
    if (choices.length < 3 || choices.length > 5) {
      throw const FormatException('Must have 3 to 5 choices.');
    }
    return choices;
  }
}
