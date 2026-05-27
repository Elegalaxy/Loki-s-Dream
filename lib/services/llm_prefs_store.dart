import 'package:flutter/foundation.dart';
import 'package:shared_preferences/shared_preferences.dart';

import '../models/gemini_model_option.dart';
import '../models/llm_backend_prefs.dart';

const _kProvider = 'llm_provider';
const _kOllamaBase = 'ollama_base_url';
const _kOllamaModel = 'ollama_model_name';
const _kGeminiModel = 'gemini_model_id';

/// Device-local LLM backend preferences.
///
/// Ollama settings (base URL + model) are device-only.
///
/// The Gemini model id is "per account": Firestore `users/{uid}.defaultGeminiModelId`
/// is the source of truth (synced via [hydrateGeminiModelFromProfile]).
/// SharedPreferences holds a local cache so cold-boot reads (Resume bar,
/// World Builder synopsis) don't wait on Firestore.
class LlmPrefsStore extends ChangeNotifier {
  LlmPrefsStore() {
    _load();
  }

  bool _ready = false;
  bool get ready => _ready;

  StoryLlmProvider _provider = StoryLlmProvider.gemini;
  String _ollamaBaseUrl = 'http://127.0.0.1:11434';
  String _ollamaModel = '';
  String _geminiModelId = GeminiModelCatalog.defaultModelId;

  StoryLlmProvider get provider => _provider;
  String get ollamaBaseUrl => _ollamaBaseUrl;
  String get ollamaModel => _ollamaModel;
  String get geminiModelId => _geminiModelId;

  Future<void> _load() async {
    final p = await SharedPreferences.getInstance();
    _provider = storyLlmProviderFromStorage(p.getString(_kProvider));
    _ollamaBaseUrl = p.getString(_kOllamaBase) ?? 'http://127.0.0.1:11434';
    _ollamaModel = p.getString(_kOllamaModel) ?? '';
    _geminiModelId =
        p.getString(_kGeminiModel) ?? GeminiModelCatalog.defaultModelId;
    _ready = true;
    debugPrint(
      '[LlmPrefsStore] loaded provider=$_provider ollamaBase=$_ollamaBaseUrl '
      'ollamaModel=$_ollamaModel geminiModel=$_geminiModelId',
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

  /// Updates the in-memory + local-cache Gemini model id. Does NOT write to
  /// Firestore — the caller (Settings) is responsible for pushing the change
  /// to `users/{uid}.defaultGeminiModelId` so it follows the account.
  Future<void> setGeminiModelId(String id) async {
    final trimmed = id.trim();
    if (trimmed.isEmpty || trimmed == _geminiModelId) return;
    _geminiModelId = trimmed;
    final p = await SharedPreferences.getInstance();
    await p.setString(_kGeminiModel, _geminiModelId);
    debugPrint('[LlmPrefsStore] setGeminiModelId -> $_geminiModelId');
    notifyListeners();
  }

  /// Called by `_GameBootstrap` once the Firestore profile is available.
  /// If the profile carries a saved model id, it overrides the local cache
  /// (Firestore is the source of truth across devices). When the profile has
  /// no value yet, we leave the local cache as-is so the user's last device
  /// choice persists until they explicitly change it.
  Future<void> hydrateGeminiModelFromProfile(String? profileModelId) async {
    if (profileModelId == null || profileModelId.trim().isEmpty) {
      debugPrint(
        '[LlmPrefsStore] hydrate skipped: profile has no defaultGeminiModelId '
        '(keeping local cache=$_geminiModelId)',
      );
      return;
    }
    if (profileModelId == _geminiModelId) {
      debugPrint(
        '[LlmPrefsStore] hydrate noop: local cache already matches profile '
        '($_geminiModelId)',
      );
      return;
    }
    debugPrint(
      '[LlmPrefsStore] hydrate from profile: $_geminiModelId -> $profileModelId',
    );
    _geminiModelId = profileModelId;
    final p = await SharedPreferences.getInstance();
    await p.setString(_kGeminiModel, _geminiModelId);
    notifyListeners();
  }
}
