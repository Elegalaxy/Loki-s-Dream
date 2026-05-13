/// Curated catalog of Gemini models the user can pick from in Settings.
/// Ratings are coarse (1-3) and reflect *relative* tradeoffs within this list,
/// not absolute benchmarks.
library;

class GeminiModelOption {
  final String id; // API model name, e.g. "gemini-2.5-flash"
  final String displayName;
  final String shortDescription;
  final String bestFor;
  final int speed; // 1 = slow, 3 = fast
  final int quality; // 1 = basic, 3 = premium
  final int cost; // 1 = cheap, 3 = expensive

  const GeminiModelOption({
    required this.id,
    required this.displayName,
    required this.shortDescription,
    required this.bestFor,
    required this.speed,
    required this.quality,
    required this.cost,
  });
}

class GeminiModelCatalog {
  static const String defaultModelId = 'gemini-2.0-flash';

  static const List<GeminiModelOption> options = [
    GeminiModelOption(
      id: 'gemini-2.0-flash-lite',
      displayName: 'Gemini 2.0 Flash-Lite',
      shortDescription:
          '2.0 family: usually the cheapest per token. Fast; weaker long-horizon reasoning than 2.5.',
      bestFor: 'Maximum savings, smoke tests, short turns.',
      speed: 3,
      quality: 1,
      cost: 1,
    ),
    GeminiModelOption(
      id: 'gemini-2.0-flash',
      displayName: 'Gemini 2.0 Flash',
      shortDescription:
          '2.0 family: mid-tier speed and cost. Older than 2.5 Flash but often noticeably cheaper.',
      bestFor: 'Budget play when 2.5 Flash is overkill.',
      speed: 2,
      quality: 2,
      cost: 1,
    ),
    GeminiModelOption(
      id: 'gemini-2.5-flash-lite',
      displayName: 'Gemini 2.5 Flash-Lite',
      shortDescription:
          'Lightest, fastest tier. Lower-quality reasoning and shorter narratives.',
      bestFor: 'Rapid testing, low-cost iteration.',
      speed: 3,
      quality: 1,
      cost: 1,
    ),
    GeminiModelOption(
      id: 'gemini-2.5-flash',
      displayName: 'Gemini 2.5 Flash',
      shortDescription:
          'Balanced production model. Good narrative quality at low latency.',
      bestFor: 'Default everyday play.',
      speed: 2,
      quality: 2,
      cost: 2,
    ),
    GeminiModelOption(
      id: 'gemini-2.5-pro',
      displayName: 'Gemini 2.5 Pro',
      shortDescription:
          'Highest reasoning depth. Richer prose and more consistent state tracking.',
      bestFor: 'Long, complex sessions where quality matters most.',
      speed: 1,
      quality: 3,
      cost: 3,
    ),
  ];

  static GeminiModelOption byIdOrDefault(String? id) {
    if (id == null) return options.firstWhere((o) => o.id == defaultModelId);
    return options.firstWhere(
      (o) => o.id == id,
      orElse: () => options.firstWhere((o) => o.id == defaultModelId),
    );
  }
}
