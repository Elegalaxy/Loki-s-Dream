import 'package:flutter/foundation.dart';
import 'package:shared_preferences/shared_preferences.dart';

import '../models/llm_backend_prefs.dart';

const _kProvider = 'llm_provider';
const _kOllamaBase = 'ollama_base_url';
const _kOllamaModel = 'ollama_model_name';

/// Device-local LLM backend preferences (not synced to Firestore).
class LlmPrefsStore extends ChangeNotifier {
  LlmPrefsStore() {
    _load();
  }

  bool _ready = false;
  bool get ready => _ready;

  StoryLlmProvider _provider = StoryLlmProvider.gemini;
  String _ollamaBaseUrl = 'http://127.0.0.1:11434';
  String _ollamaModel = '';

  StoryLlmProvider get provider => _provider;
  String get ollamaBaseUrl => _ollamaBaseUrl;
  String get ollamaModel => _ollamaModel;

  Future<void> _load() async {
    final p = await SharedPreferences.getInstance();
    _provider = storyLlmProviderFromStorage(p.getString(_kProvider));
    _ollamaBaseUrl = p.getString(_kOllamaBase) ?? 'http://127.0.0.1:11434';
    _ollamaModel = p.getString(_kOllamaModel) ?? '';
    _ready = true;
    debugPrint(
      '[LlmPrefsStore] loaded provider=$_provider ollamaBase=$_ollamaBaseUrl ollamaModel=$_ollamaModel',
    );
    notifyListeners();
  }

  Future<void> setProvider(StoryLlmProvider value) async {
    _provider = value;
    final p = await SharedPreferences.getInstance();
    await p.setString(_kProvider, storyLlmProviderToStorage(value));
    // debugPrint('[LlmPrefsStore] setProvider -> $value');
    notifyListeners();
  }

  Future<void> setOllamaBaseUrl(String url) async {
    _ollamaBaseUrl = url.trim().isEmpty ? 'http://127.0.0.1:11434' : url.trim();
    final p = await SharedPreferences.getInstance();
    await p.setString(_kOllamaBase, _ollamaBaseUrl);
    // debugPrint('[LlmPrefsStore] setOllamaBaseUrl -> $_ollamaBaseUrl');
    notifyListeners();
  }

  Future<void> setOllamaModel(String model) async {
    _ollamaModel = model.trim();
    final p = await SharedPreferences.getInstance();
    await p.setString(_kOllamaModel, _ollamaModel);
    // debugPrint('[LlmPrefsStore] setOllamaModel -> $_ollamaModel');
    notifyListeners();
  }
}
