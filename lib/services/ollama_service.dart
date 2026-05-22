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
    final raw = await _chatJson(
      baseUrl: baseUrl,
      model: model,
      systemPrompt: Prompts.storySystemPrompt,
      userPrompt: userPrompt,
    );
    debugPrint('[OllamaService] <<< story raw len=${raw.length}');
    return StoryEngineParse.storyTurnFromRaw(raw);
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
    final raw = await _chatJson(
      baseUrl: baseUrl,
      model: model,
      systemPrompt: Prompts.resurrectionSystemPrompt,
      userPrompt: userPrompt,
    );
    // debugPrint('[OllamaService] <<< Raw resurrection response:\n$raw');
    return StoryEngineParse.resurrectionFromRaw(raw);
  }

  Future<String> _chatJson({
    required String baseUrl,
    required String model,
    required String systemPrompt,
    required String userPrompt,
  }) async {
    final uri = _joinApiPath(baseUrl, '/api/chat');
    final body = json.encode({
      'model': model,
      'stream': false,
      'format': 'json',
      'messages': [
        {'role': 'system', 'content': systemPrompt},
        {'role': 'user', 'content': userPrompt},
      ],
    });
    // debugPrint('[OllamaService] POST $uri');
    final res = await http
        .post(
          uri,
          headers: {'Content-Type': 'application/json'},
          body: body,
        )
        .timeout(const Duration(minutes: 5));

    // debugPrint('[OllamaService] chat status=${res.statusCode}');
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
    return message['content'] as String;
  }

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
