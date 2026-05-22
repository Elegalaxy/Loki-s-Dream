/// Which backend generates story turns (device-local preference; not in Firestore).
enum StoryLlmProvider {
  gemini,
  ollama,
}

StoryLlmProvider storyLlmProviderFromStorage(String? raw) {
  switch (raw) {
    case 'ollama':
      return StoryLlmProvider.ollama;
    case 'gemini':
    default:
      return StoryLlmProvider.gemini;
  }
}

String storyLlmProviderToStorage(StoryLlmProvider p) =>
    p == StoryLlmProvider.ollama ? 'ollama' : 'gemini';
