import 'package:firebase_core/firebase_core.dart';
import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import 'config/env.dart';
import 'firebase_options.dart';
import 'providers/session_provider.dart';
import 'screens/auth_gate.dart';
import 'services/auth_service.dart';
import 'services/gemini_service.dart';
import 'services/session_service.dart';
import 'services/user_service.dart';
import 'services/world_service.dart';

void main() async {
  WidgetsFlutterBinding.ensureInitialized();

  await Env.load();
  await Firebase.initializeApp(
    options: DefaultFirebaseOptions.currentPlatform,
  );

  runApp(const LokisDreamApp());
}

class LokisDreamApp extends StatelessWidget {
  const LokisDreamApp({super.key});

  @override
  Widget build(BuildContext context) {
    return MultiProvider(
      providers: [
        Provider<AuthService>(create: (_) => AuthService()),
        Provider<UserService>(create: (_) => UserService()),
        Provider<WorldService>(create: (_) => WorldService()),
        Provider<SessionService>(create: (_) => SessionService()),
        Provider<GeminiService>(create: (_) => GeminiService()),
        ChangeNotifierProvider<SessionProvider>(
          create: (ctx) => SessionProvider(
            sessionService: ctx.read<SessionService>(),
            geminiService: ctx.read<GeminiService>(),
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
