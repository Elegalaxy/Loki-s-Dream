import 'package:firebase_core/firebase_core.dart';
import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import 'config/env.dart';
import 'firebase_options.dart';
import 'providers/session_provider.dart';
import 'screens/auth_gate.dart';
import 'services/auth_service.dart';
import 'services/config_service.dart';
import 'services/gemini_service.dart';
import 'services/llm_prefs_store.dart';
import 'services/ollama_service.dart';
import 'services/session_migration_service.dart';
import 'services/session_service.dart';
import 'services/synopsis_service.dart';
import 'services/user_service.dart';
import 'services/world_service.dart';

void main() async {
  WidgetsFlutterBinding.ensureInitialized();

  // Loads `.env` (bundled as a Flutter asset) into dotenv.env. Holds
  // GEMINI_API_KEY consumed by GeminiService while Firebase AI Logic is
  // disabled. NOTE: on web builds, `.env` is publicly readable on the
  // deployed site — see warning in pubspec.yaml.
  await Env.load();
  await Firebase.initializeApp(
    options: DefaultFirebaseOptions.currentPlatform,
  );

  // Best-effort load of editable config (categories, tones, themes, etc.).
  // Failures fall back to hardcoded defaults — never blocks app startup.
  final configService = ConfigService();
  await configService.load();

  runApp(LokisDreamApp(configService: configService));
}

class LokisDreamApp extends StatelessWidget {
  const LokisDreamApp({super.key, required this.configService});

  final ConfigService configService;

  @override
  Widget build(BuildContext context) {
    return MultiProvider(
      providers: [
        Provider<AuthService>(create: (_) => AuthService()),
        Provider<UserService>(create: (_) => UserService()),
        Provider<WorldService>(create: (_) => WorldService()),
        Provider<SessionService>(create: (_) => SessionService()),
        Provider<SessionMigrationService>(
          create: (_) => SessionMigrationService(),
        ),
        Provider<GeminiService>(create: (_) => GeminiService()),
        Provider<OllamaService>(create: (_) => OllamaService()),
        Provider<SynopsisService>(create: (_) => SynopsisService()),
        ChangeNotifierProvider<ConfigService>.value(value: configService),
        ChangeNotifierProvider<LlmPrefsStore>(create: (_) => LlmPrefsStore()),
        ChangeNotifierProvider<SessionProvider>(
          create: (ctx) => SessionProvider(
            sessionService: ctx.read<SessionService>(),
            migrationService: ctx.read<SessionMigrationService>(),
            geminiService: ctx.read<GeminiService>(),
            ollamaService: ctx.read<OllamaService>(),
            worldService: ctx.read<WorldService>(),
            llmPrefs: ctx.read<LlmPrefsStore>(),
          ),
        ),
      ],
      child: MaterialApp(
        title: "Loki's Dream",
        debugShowCheckedModeBanner: false,
        theme: ThemeData(
          colorScheme: ColorScheme.fromSeed(
            seedColor: Colors.deepPurple,
            brightness: Brightness.dark,
          ),
          useMaterial3: true,
        ),
        home: const AuthGate(),
      ),
    );
  }
}
