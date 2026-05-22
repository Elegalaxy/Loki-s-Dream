import 'package:flutter_dotenv/flutter_dotenv.dart';

/// Optional [.env] loader for local overrides (not used for Gemini: that goes
/// through [Firebase AI Logic](https://firebase.google.com/docs/ai-logic) /
/// Developer API via `firebase_ai`).
class Env {
  static Future<void> load() async {
    await dotenv.load(fileName: '.env');
  }
}
