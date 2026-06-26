import 'dart:convert';

import 'package:flutter/foundation.dart';
import 'package:http/http.dart' as http;

import '../config/prompts.dart';
import '../models/ollama_listed_model.dart';
import '../models/story_engine_result.dart';
import 'story_engine_parse.dart';

/// HTTP client for Ollama's `/api/chat` and `/api/tags`.
class OllamaService {
  /// GET `/api/tags` — local models with name and on-disk size when present.
  static Future<List<OllamaListedModel>> listLocalModels(String baseUrl) async {
    final uri = _joinApiPath(baseUrl, '/api/tags');
    // debugPrint('[OllamaService] GET $uri');
    final res = await http.get(uri).timeout(const Duration(seconds: 30));
    // debugPrint('[OllamaService] tags status=${res.statusCode}');
    if (res.statusCode < 200 || res.statusCode >= 300) {
      throw FormatException(
        'Ollama /api/tags failed: ${res.statusCode} ${res.body}',
      );
    }
    final decoded = json.decode(res.body);
    final models = (decoded is Map) ? decoded['models'] : null;
    if (models is! List) {
      throw const FormatException('Ollama tags response missing models list.');
    }
    final out = <OllamaListedModel>[];
    for (final m in models) {
      if (m is! Map) continue;
      final name = m['name'];
      if (name is! String) continue;
      final rawSize = m['size'];
      int? sizeBytes;
      if (rawSize is int) {
        sizeBytes = rawSize;
      } else if (rawSize is num) {
        sizeBytes = rawSize.toInt();
      }
      out.add(OllamaListedModel(name: name, sizeBytes: sizeBytes));
    }
    out.sort((a, b) => a.name.toLowerCase().compareTo(b.name.toLowerCase()));
    return out;
  }

  Future<StoryTurnResult> generateNextTurn({
    required String baseUrl,
    required String model,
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
      '[OllamaService] >>> backend=Ollama model=$model baseUrl=$baseUrl difficulty=$difficulty '
      'action="$action" danger=${actionDangerLevel ?? 'n/a'} catastrophic=$actionIsCatastrophic',
    );
    _debugPrintFullPrompt(
      tag: 'OllamaService',
      systemPrompt: Prompts.storySystemPrompt,
      userPrompt: userPrompt,
    );
    return _chatAndParseWithRetry<StoryTurnResult>(
      baseUrl: baseUrl,
      model: model,
      systemPrompt: Prompts.storySystemPrompt,
      userPrompt: userPrompt,
      responseSchema: Prompts.storyResponseSchema,
      logLabel: 'story',
      parse: (raw) =>
          StoryEngineParse.storyTurnFromRaw(raw, providerLabel: 'Ollama'),
    );
  }

  Future<ResurrectionResult> generateResurrection({
    required String baseUrl,
    required String model,
    required Map<String, dynamic> lastSceneSummary,
    required Map<String, dynamic> postPenaltyPlayerState,
  }) async {
    final userPrompt = Prompts.buildResurrectionUserPrompt(
      lastSceneSummary: lastSceneSummary,
      postPenaltyPlayerState: postPenaltyPlayerState,
    );
    // debugPrint(
    //   '[OllamaService] >>> chat model=$model resurrection prompt:\n$userPrompt',
    // );
    return _chatAndParseWithRetry<ResurrectionResult>(
      baseUrl: baseUrl,
      model: model,
      systemPrompt: Prompts.resurrectionSystemPrompt,
      userPrompt: userPrompt,
      responseSchema: Prompts.resurrectionResponseSchema,
      logLabel: 'resurrection',
      parse: (raw) =>
          StoryEngineParse.resurrectionFromRaw(raw, providerLabel: 'Ollama'),
    );
  }

  /// Calls [_chatJson] then [parse]. On a [FormatException] whose message
  /// indicates a `next_choices` count / shape problem, retries ONCE with
  /// [Prompts.choiceCountCorrectiveNote] appended. Mirrors the Gemini retry.
  Future<T> _chatAndParseWithRetry<T>({
    required String baseUrl,
    required String model,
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
          '[OllamaService] retry attempt=$attempt label=$logLabel — '
          'appending choice-count corrective note to user prompt',
        );
      }
      final raw = await _chatJson(
        baseUrl: baseUrl,
        model: model,
        systemPrompt: systemPrompt,
        userPrompt: promptForAttempt,
        responseSchema: responseSchema,
      );
      debugPrint(
        '[OllamaService] <<< $logLabel raw len=${raw.length} attempt=$attempt',
      );
      try {
        return parse(raw);
      } on FormatException catch (e) {
        final msg = e.message.toLowerCase();
        final isChoiceCountIssue =
            msg.contains('choices') || msg.contains('archetype');
        if (attempt == 0 && isChoiceCountIssue) {
          debugPrint(
            '[OllamaService] $logLabel parse failed on attempt=$attempt: '
            '${e.message} — retrying once with corrective note',
          );
          continue;
        }
        rethrow;
      }
    }
    throw StateError('unreachable: retry loop completed without return/throw');
  }

  /// POST `/api/chat`. When [responseSchema] is provided, it is passed as
  /// the `format` field (Ollama ≥ 0.5 accepts a JSON-schema object there and
  /// will constrain generation, including `minItems` / `maxItems`). Without
  /// a schema we fall back to the loose `format: "json"` mode.
  Future<String> _chatJson({
    required String baseUrl,
    required String model,
    required String systemPrompt,
    required String userPrompt,
    Map<String, dynamic>? responseSchema,
  }) async {
    final uri = _joinApiPath(baseUrl, '/api/chat');
    debugPrint(
      '[OllamaService] _chatJson model=$model '
      'format=${responseSchema != null ? 'schema-object' : 'json-string'} '
      'think=false num_ctx=$_numCtx num_predict=$_numPredict',
    );
    final body = json.encode({
      'model': model,
      'stream': false,
      'format': responseSchema ?? 'json',
      // Disable the reasoning channel. Thinking models (e.g. gemma3) otherwise
      // burn the entire output budget on a `thinking` field and return an
      // EMPTY `content`, which then fails parsing as "Empty response".
      'think': false,
      'options': <String, dynamic>{
        // Context window (prompt + output). Ollama defaults this to 4096, but
        // our story prompt alone is ~3.7k tokens, leaving almost no room for
        // the answer -> truncated JSON (done_reason="length"). Raise it so the
        // full prompt AND the structured response comfortably fit.
        'num_ctx': _numCtx,
        // Hard cap on output tokens so a full story-turn JSON can complete.
        'num_predict': _numPredict,
      },
      'messages': [
        {'role': 'system', 'content': systemPrompt},
        {'role': 'user', 'content': userPrompt},
      ],
    });
    debugPrint('[OllamaService] POST $uri (body bytes=${body.length})');
    final res = await http
        .post(
          uri,
          headers: {'Content-Type': 'application/json'},
          body: body,
        )
        .timeout(const Duration(minutes: 5));

    debugPrint('[OllamaService] chat status=${res.statusCode}');
    if (res.statusCode < 200 || res.statusCode >= 300) {
      throw FormatException(
        'Ollama chat failed: ${res.statusCode} ${res.body}',
      );
    }

    final decoded = json.decode(res.body);
    if (decoded is! Map) {
      throw const FormatException('Ollama chat response not a JSON object.');
    }
    final message = decoded['message'];
    if (message is! Map || message['content'] is! String) {
      throw const FormatException('Ollama chat response missing message.content.');
    }
    final content = message['content'] as String;
    final doneReason = decoded['done_reason']?.toString() ?? 'unknown';
    final thinking = message['thinking'];
    final thinkingLen = thinking is String ? thinking.length : 0;
    final promptTokens = decoded['prompt_eval_count'];
    final outputTokens = decoded['eval_count'];
    debugPrint(
      '[OllamaService] chat done_reason=$doneReason content_len=${content.length} '
      'thinking_len=$thinkingLen prompt_tokens=$promptTokens '
      'output_tokens=$outputTokens (num_ctx=$_numCtx num_predict=$_numPredict)',
    );

    // Truncation guard: the model stopped because it ran out of room
    // (done_reason="length"). This means either the context window (num_ctx)
    // or the output cap (num_predict) was too small for prompt + answer. Warn
    // loudly so a half-finished JSON doesn't silently fail later as "malformed".
    if (doneReason == 'length') {
      debugPrint(
        '[OllamaService] WARNING done_reason=length — response was TRUNCATED. '
        'prompt_tokens=$promptTokens output_tokens=$outputTokens. '
        'Raise _numCtx (currently $_numCtx) and/or _numPredict ($_numPredict).',
      );
      if (content.trim().isEmpty) {
        throw FormatException(
          'Ollama model "$model" hit its token limit before answering '
          '(done_reason=length, empty content). Increase the context window '
          '(num_ctx) or use a smaller prompt / non-reasoning model.',
        );
      }
    }
    if (content.trim().isEmpty) {
      debugPrint(
        '[OllamaService] EMPTY content done_reason=$doneReason '
        'thinking_len=$thinkingLen',
      );
    }
    return content;
  }

  /// Context window (prompt + generated tokens). Ollama defaults to 4096, which
  /// our ~3.7k-token story prompt nearly fills on its own — leaving no room for
  /// the answer and causing truncated JSON. Sized to fit prompt + full response.
  static const int _numCtx = 8192;

  /// Upper bound on tokens the model may generate per call. Sized generously so
  /// a full structured story-turn JSON fits without being cut off
  /// (done_reason="length"). Tune up if large turns still truncate.
  static const int _numPredict = 4096;

  static Uri _joinApiPath(String baseUrl, String path) {
    final t = baseUrl.trim();
    if (t.isEmpty) {
      throw const FormatException('Ollama base URL is empty.');
    }
    final normalized = t.endsWith('/') ? t.substring(0, t.length - 1) : t;
    final base = Uri.parse(normalized);
    final rel = path.startsWith('/') ? path.substring(1) : path;
    return base.resolve(rel);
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
