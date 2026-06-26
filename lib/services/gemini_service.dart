import 'dart:convert';

import 'package:flutter/foundation.dart';
import 'package:flutter_dotenv/flutter_dotenv.dart';
import 'package:http/http.dart' as http;

import '../config/prompts.dart';
import '../models/story_engine_result.dart';
import 'story_engine_parse.dart';

// ---------------------------------------------------------------------------
// 2026-05-19: Firebase AI Logic disabled (project lacks Blaze credit).
// Calls now go directly to the Gemini Developer API over HTTP using
// GEMINI_API_KEY from `.env`. To restore the Firebase AI path:
//   1. Uncomment the FirebaseAI-based GeminiService at the bottom of this
//      file and delete (or comment out) the HTTP-based GeminiService above.
//   2. Uncomment `import 'package:firebase_ai/firebase_ai.dart';` below.
//   3. You can leave Env.load() and the .env asset entry in place; they will
//      simply hold a key that nothing reads anymore.
// ---------------------------------------------------------------------------
// import 'package:firebase_ai/firebase_ai.dart';

/// HTTP client for the Gemini Developer API
/// (`https://generativelanguage.googleapis.com`).
///
/// Public method signatures match the previous FirebaseAI-based implementation
/// so callers in `SessionProvider` do not change.
///
/// WARNING (web/Vercel): the API key is read from `.env` which is bundled into
/// the web build as a public asset. Lock the key down in GCP (HTTP-referrer
/// restriction + per-key quota) and rotate regularly. For a truly private key,
/// proxy these calls through a serverless function instead.
class GeminiService {
  GeminiService();

  static const String _apiBase =
      'https://generativelanguage.googleapis.com/v1beta';

  /// Reads `GEMINI_API_KEY` from dotenv. Throws a clear [StateError] if it is
  /// missing so the developer notices in dev rather than getting an opaque
  /// 400 from Google.
  String get _apiKey {
    final raw = dotenv.env['GEMINI_API_KEY'];
    if (raw == null || raw.trim().isEmpty) {
      throw StateError(
        'GEMINI_API_KEY is not set in .env. Add a line:\n'
        '  GEMINI_API_KEY=AIza...\n'
        'or switch the LLM provider to Ollama in Settings.',
      );
    }
    return raw.trim();
  }

  /// Calls the Story Engine and returns a validated turn result.
  Future<StoryTurnResult> generateNextTurn({
    required String modelId,
    required String action,
    String? actionArchetype,
    String? actionDangerLevel,
    bool actionIsCatastrophic = false,
    required String difficulty,
    required Map<String, dynamic> playerState,
    required List<Map<String, dynamic>> recentHistory,
    List<String> worldTone = const <String>[],
    List<String> worldThemes = const <String>[],
    String worldSettingDigest = '',
  }) async {
    final userPrompt = Prompts.buildStoryUserPrompt(
      action: action,
      actionArchetype: actionArchetype,
      actionDangerLevel: actionDangerLevel,
      actionIsCatastrophic: actionIsCatastrophic,
      playerState: playerState,
      recentHistory: recentHistory,
      difficulty: difficulty,
      worldTone: worldTone,
      worldThemes: worldThemes,
      worldSettingDigest: worldSettingDigest,
    );
    debugPrint(
      '[GeminiService] worldSettingDigest len=${worldSettingDigest.length}',
    );
    debugPrint(
      '[GeminiService] >>> backend=GeminiDeveloperAPI model=$modelId difficulty=$difficulty '
      'action="$action" danger=${actionDangerLevel ?? 'n/a'} catastrophic=$actionIsCatastrophic',
    );
    _debugPrintFullPrompt(
      tag: 'GeminiService',
      systemPrompt: Prompts.storySystemPrompt,
      userPrompt: userPrompt,
    );
    return _generateAndParseWithRetry<StoryTurnResult>(
      modelId: modelId,
      systemPrompt: Prompts.storySystemPrompt,
      userPrompt: userPrompt,
      responseSchema: Prompts.storyResponseSchema,
      logLabel: 'story',
      parse: (raw) =>
          StoryEngineParse.storyTurnFromRaw(raw, providerLabel: 'Gemini'),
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
    debugPrint(
      '[GeminiService] >>> backend=GeminiDeveloperAPI model=$modelId resurrection',
    );
    return _generateAndParseWithRetry<ResurrectionResult>(
      modelId: modelId,
      systemPrompt: Prompts.resurrectionSystemPrompt,
      userPrompt: userPrompt,
      responseSchema: Prompts.resurrectionResponseSchema,
      logLabel: 'resurrection',
      parse: (raw) =>
          StoryEngineParse.resurrectionFromRaw(raw, providerLabel: 'Gemini'),
    );
  }

  /// Calls [_generateContent] then [parse]. On a [FormatException] whose
  /// message indicates a `next_choices` count / shape problem, retries ONCE
  /// with [Prompts.choiceCountCorrectiveNote] appended to the user prompt.
  /// Any other failure (or a second failure) is rethrown untouched.
  Future<T> _generateAndParseWithRetry<T>({
    required String modelId,
    required String systemPrompt,
    required String userPrompt,
    required Map<String, dynamic> responseSchema,
    required T Function(String raw) parse,
    required String logLabel,
  }) async {
    for (var attempt = 0; attempt < 2; attempt++) {
      final promptForAttempt = attempt == 0
          ? userPrompt
          : '$userPrompt\n\n${Prompts.choiceCountCorrectiveNote}';
      if (attempt == 1) {
        debugPrint(
          '[GeminiService] retry attempt=$attempt label=$logLabel — '
          'appending choice-count corrective note to user prompt',
        );
      }
      final raw = await _generateContent(
        modelId: modelId,
        systemPrompt: systemPrompt,
        userPrompt: promptForAttempt,
        responseSchema: responseSchema,
      );
      debugPrint(
        '[GeminiService] <<< $logLabel raw len=${raw.length} attempt=$attempt',
      );
      try {
        return parse(raw);
      } on FormatException catch (e) {
        final msg = e.message.toLowerCase();
        final isChoiceCountIssue =
            msg.contains('choices') || msg.contains('archetype');
        if (attempt == 0 && isChoiceCountIssue) {
          debugPrint(
            '[GeminiService] $logLabel parse failed on attempt=$attempt: '
            '${e.message} — retrying once with corrective note',
          );
          continue;
        }
        rethrow;
      }
    }
    throw StateError('unreachable: retry loop completed without return/throw');
  }

  /// Low-level POST to `:generateContent`. Returns the model's raw text
  /// (still JSON-shaped because we ask for `responseMimeType=application/json`).
  ///
  /// [responseSchema], when non-null, is forwarded as
  /// `generationConfig.responseSchema` and forces Gemini to obey our shape
  /// (in particular `next_choices` minItems=3 / maxItems=5).
  Future<String> _generateContent({
    required String modelId,
    required String systemPrompt,
    required String userPrompt,
    Map<String, dynamic>? responseSchema,
  }) async {
    final encodedModel = Uri.encodeComponent(modelId);
    // Build the URI with the API key appended as a query parameter. We log
    // only the path (NOT the key) below so the key never appears in console
    // output / saved terminal files.
    final uri = Uri.parse(
      '$_apiBase/models/$encodedModel:generateContent?key=$_apiKey',
    );

    final generationConfig = <String, dynamic>{
      'responseMimeType': 'application/json',
      'temperature': 0.9,
      if (responseSchema != null) 'responseSchema': responseSchema,
    };
    debugPrint(
      '[GeminiService] generationConfig schema=${responseSchema != null}',
    );

    final body = json.encode({
      'systemInstruction': {
        'parts': [
          {'text': systemPrompt},
        ],
      },
      'contents': [
        {
          'role': 'user',
          'parts': [
            {'text': userPrompt},
          ],
        },
      ],
      'generationConfig': generationConfig,
    });

    debugPrint(
      '[GeminiService] POST $_apiBase/models/$encodedModel:generateContent (key redacted)',
    );
    final res = await http
        .post(
          uri,
          headers: {'Content-Type': 'application/json'},
          body: body,
        )
        .timeout(const Duration(minutes: 5));
    debugPrint('[GeminiService] status=${res.statusCode} bodyLen=${res.body.length}');

    if (res.statusCode < 200 || res.statusCode >= 300) {
      throw FormatException(
        'Gemini API failed: ${res.statusCode} ${res.body}',
      );
    }

    final Object? decoded = json.decode(res.body);
    if (decoded is! Map) {
      throw const FormatException('Gemini response not a JSON object.');
    }

    // Surface prompt-level blocks (e.g., safety) explicitly rather than
    // throwing a generic "missing candidates" error.
    final promptFeedback = decoded['promptFeedback'];
    if (promptFeedback is Map && promptFeedback['blockReason'] != null) {
      throw FormatException(
        'Gemini blocked the prompt: ${promptFeedback['blockReason']}. '
        'Full feedback: ${json.encode(promptFeedback)}',
      );
    }

    final candidates = decoded['candidates'];
    if (candidates is! List || candidates.isEmpty) {
      throw FormatException(
        'Gemini response missing candidates. Body: ${res.body}',
      );
    }
    final first = candidates.first;
    if (first is! Map) {
      throw const FormatException('Gemini candidate is not a JSON object.');
    }
    final content = first['content'];
    if (content is! Map) {
      throw FormatException(
        'Gemini candidate.content missing. finishReason='
        '${first['finishReason']} body=${res.body}',
      );
    }
    final parts = content['parts'];
    if (parts is! List || parts.isEmpty) {
      throw const FormatException('Gemini content.parts is empty.');
    }
    final firstPart = parts.first;
    if (firstPart is! Map || firstPart['text'] is! String) {
      throw const FormatException('Gemini content.parts[0].text missing.');
    }
    return firstPart['text'] as String;
  }
}

/// Dumps the full system + user prompt to the debug console with clear
/// delimiters. `debugPrint` is a no-op in release builds, so this never ships.
/// Used to verify the new pacing instructions and setting digest reach the
/// model on every turn.
void _debugPrintFullPrompt({
  required String tag,
  required String systemPrompt,
  required String userPrompt,
}) {
  debugPrint('[$tag] ========== STORY PROMPT (SYSTEM) ==========');
  for (final line in systemPrompt.split('\n')) {
    debugPrint('[$tag] | $line');
  }
  debugPrint('[$tag] ========== STORY PROMPT (USER) ==========');
  for (final line in userPrompt.split('\n')) {
    debugPrint('[$tag] | $line');
  }
  debugPrint('[$tag] ========== END PROMPT ==========');
}

// ---------------------------------------------------------------------------
// PREVIOUS IMPLEMENTATION (Firebase AI Logic) — kept for one-step rollback.
// To restore: comment out the GeminiService class above, uncomment the
// `firebase_ai` import near the top of this file, and uncomment everything
// below.
// ---------------------------------------------------------------------------
//
// class GeminiService {
//   GeminiService() : _firebaseAi = FirebaseAI.googleAI();
//
//   final FirebaseAI _firebaseAi;
//   final Map<String, GenerativeModel> _modelCache = {};
//
//   GenerativeModel _modelFor(String modelId, String systemPrompt) {
//     final cacheKey = '$modelId::${systemPrompt.hashCode}';
//     return _modelCache.putIfAbsent(
//       cacheKey,
//       () => _firebaseAi.generativeModel(
//         model: modelId,
//         systemInstruction: Content.system(systemPrompt),
//         generationConfig: GenerationConfig(
//           responseMimeType: 'application/json',
//           temperature: 0.9,
//         ),
//       ),
//     );
//   }
//
//   /// Calls the Story Engine and returns a validated turn result.
//   Future<StoryTurnResult> generateNextTurn({
//     required String modelId,
//     required String action,
//     String? actionArchetype,
//     required String difficulty,
//     required Map<String, dynamic> playerState,
//     required List<Map<String, dynamic>> recentHistory,
//     List<String> worldTone = const <String>[],
//     List<String> worldThemes = const <String>[],
//   }) async {
//     final userPrompt = Prompts.buildStoryUserPrompt(
//       action: action,
//       actionArchetype: actionArchetype,
//       playerState: playerState,
//       recentHistory: recentHistory,
//       difficulty: difficulty,
//       worldTone: worldTone,
//       worldThemes: worldThemes,
//     );
//     final response = await _modelFor(modelId, Prompts.storySystemPrompt)
//         .generateContent([Content.text(userPrompt)]);
//     final raw = response.text ?? '';
//     return StoryEngineParse.storyTurnFromRaw(raw);
//   }
//
//   /// Calls the Resurrection prompt (PRD §12.3).
//   Future<ResurrectionResult> generateResurrection({
//     required String modelId,
//     required Map<String, dynamic> lastSceneSummary,
//     required Map<String, dynamic> postPenaltyPlayerState,
//   }) async {
//     final userPrompt = Prompts.buildResurrectionUserPrompt(
//       lastSceneSummary: lastSceneSummary,
//       postPenaltyPlayerState: postPenaltyPlayerState,
//     );
//     final response = await _modelFor(modelId, Prompts.resurrectionSystemPrompt)
//         .generateContent([Content.text(userPrompt)]);
//     final raw = response.text ?? '';
//     return StoryEngineParse.resurrectionFromRaw(raw);
//   }
// }
