import 'package:flutter_dotenv/flutter_dotenv.dart';

/// Centralized accessor for environment-loaded secrets.
/// Call [Env.load] once during app startup before reading any keys.
class Env {
  static Future<void> load() async {
    await dotenv.load(fileName: '.env');
  }

  static String get geminiApiKey {
    final key = dotenv.maybeGet('GEMINI_API_KEY') ?? '';
    if (key.isEmpty || key == 'PASTE_YOUR_GEMINI_KEY_HERE') {
      throw StateError(
        'GEMINI_API_KEY is missing or placeholder. Set it in .env at project root.',
      );
    }
    return key;
  }
}
