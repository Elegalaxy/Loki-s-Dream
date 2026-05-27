import 'package:firebase_auth/firebase_auth.dart';
import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../models/user_profile.dart';
import '../providers/session_provider.dart';
import '../services/auth_service.dart';
import '../services/llm_prefs_store.dart';
import '../services/user_service.dart';
import 'home_shell.dart';
import 'profile_setup_screen.dart';
import 'sign_in_screen.dart';

/// App-level router driven by Firebase Auth state + Firestore profile state.
///
/// States:
///   1. Loading auth        -> spinner
///   2. No user             -> SignInScreen
///   3. User, profile null  -> ProfileSetupScreen
///   4. User + profile      -> HomeShell (after SessionProvider.bootstrap)
class AuthGate extends StatelessWidget {
  const AuthGate({super.key});

  @override
  Widget build(BuildContext context) {
    final auth = context.read<AuthService>();
    return StreamBuilder<User?>(
      stream: auth.userChanges,
      builder: (context, authSnap) {
        if (authSnap.connectionState == ConnectionState.waiting) {
          return const _LoadingScreen(label: 'Connecting...');
        }
        final user = authSnap.data;
        if (user == null) {
          // Never call [SessionProvider.clear] synchronously here — it
          // notifyListeners() and will throw "setState() during build".
          WidgetsBinding.instance.addPostFrameCallback((_) {
            if (!context.mounted) return;
            context.read<SessionProvider>().clear();
          });
          return const SignInScreen();
        }
        return _ProfileGate(user: user);
      },
    );
  }
}

class _ProfileGate extends StatelessWidget {
  const _ProfileGate({required this.user});

  final User user;

  @override
  Widget build(BuildContext context) {
    final users = context.read<UserService>();
    return StreamBuilder<UserProfile?>(
      stream: users.watchProfile(user.uid),
      builder: (context, profileSnap) {
        if (profileSnap.connectionState == ConnectionState.waiting) {
          return const _LoadingScreen(label: 'Loading profile...');
        }
        final profile = profileSnap.data;
        if (profile == null) {
          return ProfileSetupScreen(user: user);
        }
        return _GameBootstrap(user: user, profile: profile);
      },
    );
  }
}

/// Once a profile exists, ensure the SessionProvider is bootstrapped for this
/// uid before rendering [HomeShell] (session stream used for Resume bar).
class _GameBootstrap extends StatefulWidget {
  const _GameBootstrap({required this.user, required this.profile});

  final User user;
  final UserProfile profile;

  @override
  State<_GameBootstrap> createState() => _GameBootstrapState();
}

class _GameBootstrapState extends State<_GameBootstrap> {
  Future<void>? _bootstrapFuture;
  String? _lastBootstrappedUid;
  String? _lastHydratedModelForUid;

  void _kick(BuildContext context) {
    final provider = context.read<SessionProvider>();
    if (_lastBootstrappedUid == widget.user.uid && provider.bootstrapped) {
      return;
    }
    _lastBootstrappedUid = widget.user.uid;
    _bootstrapFuture = provider.bootstrap(widget.user.uid);
  }

  /// Pushes the per-account Gemini model from the Firestore profile into
  /// `LlmPrefsStore`. Runs once per uid; no-op if the profile has no value
  /// yet (new accounts) so the device's local cache wins until the user
  /// explicitly picks a model in Settings.
  void _hydrateLlmPrefs(BuildContext context) {
    if (_lastHydratedModelForUid == widget.user.uid) return;
    _lastHydratedModelForUid = widget.user.uid;
    final llmPrefs = context.read<LlmPrefsStore>();
    final modelId = widget.profile.defaultGeminiModelId;
    debugPrint(
      '[AuthGate] hydrate LlmPrefsStore for uid=${widget.user.uid} '
      'profileModel=${modelId ?? "(none)"}',
    );
    llmPrefs.hydrateGeminiModelFromProfile(modelId);
  }

  @override
  Widget build(BuildContext context) {
    _kick(context);
    _hydrateLlmPrefs(context);
    return FutureBuilder<void>(
      future: _bootstrapFuture,
      builder: (context, snap) {
        if (snap.connectionState == ConnectionState.waiting) {
          return const _LoadingScreen(label: 'Preparing your dream...');
        }
        if (snap.hasError) {
          debugPrint('[AuthGate] bootstrap error: ${snap.error}');
          return _LoadingScreen(
            label: 'Failed to load session.\n${snap.error}',
            isError: true,
          );
        }
        return const HomeShell();
      },
    );
  }
}

class _LoadingScreen extends StatelessWidget {
  const _LoadingScreen({required this.label, this.isError = false});

  final String label;
  final bool isError;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    return Scaffold(
      body: Center(
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            if (!isError) const CircularProgressIndicator(),
            if (!isError) const SizedBox(height: 16),
            Padding(
              padding: const EdgeInsets.symmetric(horizontal: 24),
              child: Text(
                label,
                textAlign: TextAlign.center,
                style: theme.textTheme.bodyMedium?.copyWith(
                  color: isError ? theme.colorScheme.error : null,
                ),
              ),
            ),
          ],
        ),
      ),
    );
  }
}
