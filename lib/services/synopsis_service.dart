import 'dart:async';
import 'dart:convert';

import 'package:flutter/foundation.dart';
import 'package:flutter_dotenv/flutter_dotenv.dart';
import 'package:http/http.dart' as http;

import '../models/llm_backend_prefs.dart';
import '../models/world_draft.dart';

/// Generates a 2-4 sentence player-facing synopsis from a [WorldDraft].
///
/// Uses the user's currently selected LLM backend (Gemini Developer API or
/// a local Ollama instance). Returns a plain text string; no JSON shape.
/// Throws on network/HTTP/format errors so callers can surface a toast.
class SynopsisService {
  SynopsisService();

  static const String _geminiBase =
      'https://generativelanguage.googleapis.com/v1beta';

  /// Default Gemini model used for synopsis generation. Smaller / cheaper
  /// than the story-engine models; this is a one-shot summarization, not
  /// turn-by-turn narration.
  static const String _defaultGeminiModel = 'gemini-2.5-flash';

  Future<String> generateSynopsis({
    required WorldDraft draft,
    required StoryLlmProvider provider,
    required String ollamaBaseUrl,
    required String ollamaModel,
    String? geminiModelId,
  }) async {
    final userPrompt = _buildPrompt(draft);
    debugPrint(
      '[SynopsisService] generate provider=$provider promptLen=${userPrompt.length} '
      'powerSystems=${draft.powerSystems.length} factions=${draft.factions.length} '
      'tone="${draft.tone}" themes=${draft.themes.length}',
    );
    switch (provider) {
      case StoryLlmProvider.gemini:
        return _generateViaGemini(
          modelId: (geminiModelId == null || geminiModelId.trim().isEmpty)
              ? _defaultGeminiModel
              : geminiModelId.trim(),
          userPrompt: userPrompt,
        );
      case StoryLlmProvider.ollama:
        return _generateViaOllama(
          baseUrl: ollamaBaseUrl,
          model: ollamaModel,
          userPrompt: userPrompt,
        );
    }
  }

  /// Assembles a compact, structured "world summary" prompt. Includes
  /// every field the user has filled in. Keeps the prompt short so it
  /// works on both small Ollama models and Gemini Flash.
  String _buildPrompt(WorldDraft draft) {
    final b = StringBuffer();
    b.writeln('Write a 2-4 sentence synopsis (player-facing) for this world.');
    b.writeln('Plain prose. No headings. No lists. No JSON. No quotes.');
    b.writeln('Hook the reader: hint at premise, stakes, and mood.');
    b.writeln('Do NOT mention the protagonist by name; address them as "you".');
    b.writeln('---');
    b.writeln('Title: ${draft.title.trim()}');
    if (draft.tagline.trim().isNotEmpty) {
      b.writeln('Tagline: ${draft.tagline.trim()}');
    }
    if (draft.tone.trim().isNotEmpty) {
      b.writeln('Tone: ${draft.tone.trim()}');
    }
    if (draft.themes.isNotEmpty) {
      b.writeln('Themes: ${draft.themes.join(', ')}');
    }
    if (draft.categories.isNotEmpty) {
      b.writeln('Categories: ${draft.categories.join(', ')}');
    }
    if (draft.era.trim().isNotEmpty) {
      b.writeln('Era: ${draft.era.trim()}');
    }
    if (draft.techLevel.trim().isNotEmpty) {
      b.writeln('Tech level (key): ${draft.techLevel.trim()}');
    }
    if (draft.factions.isNotEmpty) {
      b.writeln('Factions: ${draft.factions.join('; ')}');
    }
    if (draft.cosmology.trim().isNotEmpty) {
      b.writeln('Cosmology: ${draft.cosmology.trim()}');
    }
    if (draft.languagesCultures.trim().isNotEmpty) {
      b.writeln('Languages & cultures: ${draft.languagesCultures.trim()}');
    }
    if (draft.loreCanon.trim().isNotEmpty) {
      b.writeln('Lore canon:\n${draft.loreCanon.trim()}');
    }
    if (draft.powerSystems.isNotEmpty) {
      b.writeln('Power systems:');
      for (final p in draft.powerSystems) {
        b.writeln('- ${p.summaryLine()}');
      }
    }
    if (draft.playerName.trim().isNotEmpty ||
        draft.effectiveArchetypeLabel.trim().isNotEmpty) {
      b.writeln(
        'Default protagonist: ${draft.playerName.trim()} '
        '(${draft.effectiveArchetypeLabel.trim()})',
      );
    }
    if (draft.backstory.trim().isNotEmpty) {
      b.writeln('Backstory: ${draft.backstory.trim()}');
    }
    if (draft.startingLocation.trim().isNotEmpty) {
      b.writeln('Starting location: ${draft.startingLocation.trim()}');
    }
    if (draft.goals.trim().isNotEmpty) {
      b.writeln('Goals hint: ${draft.goals.trim()}');
    }
    return b.toString();
  }

  // ---------------------------------------------------------------------------
  // Gemini
  // ---------------------------------------------------------------------------

  String get _geminiApiKey {
    final raw = dotenv.env['GEMINI_API_KEY'];
    if (raw == null || raw.trim().isEmpty) {
      throw StateError(
        'GEMINI_API_KEY is not set in .env. '
        'Add a key or switch the LLM provider to Ollama in Settings.',
      );
    }
    return raw.trim();
  }

  Future<String> _generateViaGemini({
    required String modelId,
    required String userPrompt,
  }) async {
    final encodedModel = Uri.encodeComponent(modelId);
    final uri = Uri.parse(
      '$_geminiBase/models/$encodedModel:generateContent?key=$_geminiApiKey',
    );

    final body = json.encode({
      'systemInstruction': {
        'parts': [
          {
            'text':
                'You write concise, hook-laden world synopses for a tabletop-style '
                    'AI roleplay app. Output 2-4 sentences of plain prose only.',
          },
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
      'generationConfig': {
        'temperature': 0.7,
      },
    });

    debugPrint(
      '[SynopsisService] Gemini POST model=$modelId (key redacted)',
    );
    final res = await http
        .post(
          uri,
          headers: {'Content-Type': 'application/json'},
          body: body,
        )
        .timeout(const Duration(minutes: 2));
    debugPrint(
      '[SynopsisService] Gemini status=${res.statusCode} bodyLen=${res.body.length}',
    );

    if (res.statusCode < 200 || res.statusCode >= 300) {
      throw FormatException(
        'Gemini synopsis call failed: ${res.statusCode} ${res.body}',
      );
    }

    final Object? decoded = json.decode(res.body);
    if (decoded is! Map) {
      throw const FormatException('Gemini response not a JSON object.');
    }
    final candidates = decoded['candidates'];
    if (candidates is! List || candidates.isEmpty) {
      throw FormatException(
        'Gemini synopsis missing candidates. Body: ${res.body}',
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
    return _normalize((firstPart['text'] as String));
  }

  // ---------------------------------------------------------------------------
  // Ollama
  // ---------------------------------------------------------------------------

  Future<String> _generateViaOllama({
    required String baseUrl,
    required String model,
    required String userPrompt,
  }) async {
    if (model.trim().isEmpty) {
      throw StateError(
        'Ollama model name is empty. Pick a model in Settings → Story backend.',
      );
    }
    final uri = _joinPath(baseUrl, '/api/chat');
    final body = json.encode({
      'model': model,
      'stream': false,
      'messages': [
        {
          'role': 'system',
          'content':
              'You write concise, hook-laden world synopses for a tabletop-style '
                  'AI roleplay app. Output 2-4 sentences of plain prose only.',
        },
        {'role': 'user', 'content': userPrompt},
      ],
    });
    debugPrint('[SynopsisService] Ollama POST $uri model=$model');
    final res = await http
        .post(
          uri,
          headers: {'Content-Type': 'application/json'},
          body: body,
        )
        .timeout(const Duration(minutes: 2));
    debugPrint(
      '[SynopsisService] Ollama status=${res.statusCode} bodyLen=${res.body.length}',
    );

    if (res.statusCode < 200 || res.statusCode >= 300) {
      throw FormatException(
        'Ollama synopsis call failed: ${res.statusCode} ${res.body}',
      );
    }
    final decoded = json.decode(res.body);
    if (decoded is! Map) {
      throw const FormatException('Ollama chat response not a JSON object.');
    }
    final message = decoded['message'];
    if (message is! Map || message['content'] is! String) {
      throw const FormatException(
        'Ollama chat response missing message.content.',
      );
    }
    return _normalize(message['content'] as String);
  }

  String _normalize(String raw) {
    var s = raw.trim();
    // Strip wrapping quotes the model occasionally adds.
    if (s.length > 2 &&
        ((s.startsWith('"') && s.endsWith('"')) ||
            (s.startsWith("'") && s.endsWith("'")))) {
      s = s.substring(1, s.length - 1).trim();
    }
    // Collapse weird internal whitespace runs but keep paragraph breaks.
    s = s.replaceAll(RegExp(r'[ \t]+'), ' ');
    return s;
  }

  /// Tolerant URL join (mirrors OllamaService's private helper).
  Uri _joinPath(String baseUrl, String path) {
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
