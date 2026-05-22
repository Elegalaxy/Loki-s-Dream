import 'dart:async';

import 'package:firebase_auth/firebase_auth.dart';
import 'package:flutter/foundation.dart';
import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../models/user_profile.dart';
import '../services/auth_service.dart';
import '../services/user_service.dart';

/// Thrown by [_resolveIdentifierToEmail] when the user typed a handle that
/// either fails validation or doesn't resolve to a registered email. Carries
/// a UI-ready message; [_runGuarded] surfaces it as-is.
class _HandleLookupException implements Exception {
  _HandleLookupException(this.message);
  final String message;
  @override
  String toString() => message;
}

/// Sign-in screen with Google (web only) + Email/Password tabs (PRD §7).
///
/// Shown by the app-level auth gate whenever `FirebaseAuth.currentUser` is
/// null. After successful sign-in the gate routes to ProfileSetupScreen (if no
/// profile doc exists) or directly to GameScreen.
class SignInScreen extends StatefulWidget {
  const SignInScreen({super.key});

  @override
  State<SignInScreen> createState() => _SignInScreenState();
}

class _SignInScreenState extends State<SignInScreen>
    with SingleTickerProviderStateMixin {
  late final TabController _tabs;
  bool _busy = false;
  String? _error;

  @override
  void initState() {
    super.initState();
    _tabs = TabController(length: 2, vsync: this);
  }

  @override
  void dispose() {
    _tabs.dispose();
    super.dispose();
  }

  Future<void> _runGuarded(Future<void> Function() action) async {
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      await action();
    } on _HandleLookupException catch (e) {
      debugPrint('[SignIn] HandleLookupException: ${e.message}');
      setState(() => _error = e.message);
    } on FirebaseAuthException catch (e) {
      debugPrint('[SignIn] FirebaseAuthException ${e.code}: ${e.message}');
      setState(() => _error = _humanizeAuthError(e));
    } catch (e) {
      debugPrint('[SignIn] Error: $e');
      setState(() => _error = e.toString());
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  /// Maps a user-typed identifier to an email address.
  ///
  /// Rule: anything containing `@` is treated as an email and returned as-is
  /// (trimmed). Anything else is treated as a handle, validated against the
  /// same regex used at profile creation, and resolved through
  /// `usernames/{handleLower}.email` via [UserService.resolveEmailForHandle].
  ///
  /// Throws [_HandleLookupException] with a UI-ready message on any failure.
  Future<String> _resolveIdentifierToEmail(
    String rawIdentifier,
    UserService users,
  ) async {
    final identifier = rawIdentifier.trim();
    debugPrint('[SignIn] resolveIdentifier input="$identifier"');
    if (identifier.contains('@')) {
      debugPrint('[SignIn] resolveIdentifier -> email path');
      return identifier;
    }
    final handleError = validateHandle(identifier);
    if (handleError != null) {
      debugPrint('[SignIn] resolveIdentifier handle invalid: $handleError');
      throw _HandleLookupException(handleError);
    }
    final email = await users.resolveEmailForHandle(identifier);
    debugPrint(
      '[SignIn] resolveIdentifier handle="$identifier" -> hasEmail=${email != null}',
    );
    if (email == null) {
      throw _HandleLookupException(
        'No account with that handle, or the handle is from before '
        'handle-login was added. Sign in with your email this time — '
        "we'll remember your handle next time.",
      );
    }
    return email;
  }

  Future<void> _doSignIn(String identifier, String password) async {
    final auth = context.read<AuthService>();
    final users = context.read<UserService>();
    final email = await _resolveIdentifierToEmail(identifier, users);
    debugPrint('[SignIn] signing in email=$email');
    await auth.signInWithEmail(email: email, password: password);
    // Lazy backfill: ensure the username doc has the current email so the
    // next handle-login works. Fire-and-forget; never block the UI.
    final user = auth.currentUser;
    if (user != null && user.email != null && user.email!.isNotEmpty) {
      unawaited(
        users.syncUsernameEmailFromAuth(uid: user.uid, email: user.email!),
      );
    }
  }

  Future<void> _doForgot(String identifier) async {
    final auth = context.read<AuthService>();
    final users = context.read<UserService>();
    final email = await _resolveIdentifierToEmail(identifier, users);
    debugPrint('[SignIn] sending password reset to $email');
    await auth.sendPasswordReset(email);
    if (!mounted) return;
    ScaffoldMessenger.of(context).showSnackBar(
      SnackBar(content: Text('Password reset sent to $email')),
    );
  }

  @override
  Widget build(BuildContext context) {
    final auth = context.read<AuthService>();
    final theme = Theme.of(context);

    return Scaffold(
      body: SafeArea(
        child: Center(
          child: ConstrainedBox(
            constraints: const BoxConstraints(maxWidth: 420),
            child: SingleChildScrollView(
              padding: const EdgeInsets.all(24),
              child: Column(
                mainAxisSize: MainAxisSize.min,
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  Icon(
                    Icons.auto_stories,
                    size: 56,
                    color: theme.colorScheme.primary,
                  ),
                  const SizedBox(height: 12),
                  Text(
                    "Loki's Dream",
                    textAlign: TextAlign.center,
                    style: theme.textTheme.headlineMedium,
                  ),
                  const SizedBox(height: 4),
                  Text(
                    'Sign in to begin a story.',
                    textAlign: TextAlign.center,
                    style: theme.textTheme.bodyMedium,
                  ),
                  const SizedBox(height: 24),
                  if (kIsWeb) ...[
                    FilledButton.icon(
                      onPressed: _busy
                          ? null
                          : () => _runGuarded(auth.signInWithGoogleWeb),
                      icon: const Icon(Icons.login),
                      label: const Text('Continue with Google'),
                    ),
                    const SizedBox(height: 16),
                    Row(
                      children: [
                        const Expanded(child: Divider()),
                        Padding(
                          padding: const EdgeInsets.symmetric(horizontal: 8),
                          child: Text('or', style: theme.textTheme.bodySmall),
                        ),
                        const Expanded(child: Divider()),
                      ],
                    ),
                    const SizedBox(height: 8),
                  ],
                  TabBar(
                    controller: _tabs,
                    tabs: const [
                      Tab(text: 'Sign in'),
                      Tab(text: 'Create account'),
                    ],
                  ),
                  const SizedBox(height: 8),
                  SizedBox(
                    height: 280,
                    child: TabBarView(
                      controller: _tabs,
                      children: [
                        _SignInForm(
                          busy: _busy,
                          onSubmit: (identifier, password) => _runGuarded(
                            () => _doSignIn(identifier, password),
                          ),
                          onForgot: (identifier) =>
                              _runGuarded(() => _doForgot(identifier)),
                        ),
                        _SignUpForm(
                          busy: _busy,
                          onSubmit: (email, password) => _runGuarded(
                            () => auth.signUpWithEmail(
                              email: email,
                              password: password,
                            ),
                          ),
                        ),
                      ],
                    ),
                  ),
                  if (_error != null) ...[
                    const SizedBox(height: 8),
                    Text(
                      _error!,
                      style: theme.textTheme.bodySmall?.copyWith(
                        color: theme.colorScheme.error,
                      ),
                    ),
                  ],
                ],
              ),
            ),
          ),
        ),
      ),
    );
  }
}

String _humanizeAuthError(FirebaseAuthException e) {
  switch (e.code) {
    case 'invalid-email':
      return 'That email address is malformed.';
    case 'user-disabled':
      return 'This account has been disabled.';
    case 'user-not-found':
    case 'wrong-password':
    case 'invalid-credential':
      return 'Email or password is incorrect.';
    case 'email-already-in-use':
      return 'An account already exists for that email.';
    case 'weak-password':
      return 'Password is too weak (use at least 6 characters).';
    case 'popup-closed-by-user':
      return 'Sign-in cancelled.';
    case 'network-request-failed':
      return 'Network error. Check your connection.';
    default:
      return e.message ?? e.code;
  }
}

class _SignInForm extends StatefulWidget {
  const _SignInForm({
    required this.busy,
    required this.onSubmit,
    required this.onForgot,
  });

  final bool busy;

  /// Receives the raw identifier (either an email or a handle) plus the
  /// password. The screen-level [_SignInScreenState._doSignIn] decides which
  /// it is and dispatches accordingly.
  final void Function(String identifier, String password) onSubmit;

  /// Receives the raw identifier for password-reset. Resolved to an email by
  /// the screen before calling Firebase.
  final void Function(String identifier) onForgot;

  @override
  State<_SignInForm> createState() => _SignInFormState();
}

class _SignInFormState extends State<_SignInForm> {
  final _identifier = TextEditingController();
  final _password = TextEditingController();
  final _formKey = GlobalKey<FormState>();

  @override
  void dispose() {
    _identifier.dispose();
    _password.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    return Form(
      key: _formKey,
      child: ListView(
        padding: const EdgeInsets.symmetric(vertical: 8),
        children: [
          TextFormField(
            controller: _identifier,
            decoration: const InputDecoration(
              labelText: 'Email or handle',
              helperText: 'e.g. you@example.com or loki_player',
            ),
            keyboardType: TextInputType.emailAddress,
            // `username` covers both email- and handle-style inputs; password
            // managers will still autofill the paired credential.
            autofillHints: const [AutofillHints.username],
            validator: (v) => (v == null || v.trim().isEmpty)
                ? 'Email or handle is required.'
                : null,
          ),
          const SizedBox(height: 8),
          TextFormField(
            controller: _password,
            decoration: const InputDecoration(labelText: 'Password'),
            obscureText: true,
            autofillHints: const [AutofillHints.password],
            validator: (v) =>
                (v == null || v.isEmpty) ? 'Password is required.' : null,
          ),
          const SizedBox(height: 12),
          FilledButton(
            onPressed: widget.busy
                ? null
                : () {
                    if (_formKey.currentState!.validate()) {
                      widget.onSubmit(_identifier.text.trim(), _password.text);
                    }
                  },
            child: const Text('Sign in'),
          ),
          TextButton(
            onPressed: widget.busy
                ? null
                : () {
                    final id = _identifier.text.trim();
                    if (id.isEmpty) {
                      ScaffoldMessenger.of(context).showSnackBar(
                        const SnackBar(
                          content: Text(
                            'Enter your email or handle above first, '
                            'then tap forgot password.',
                          ),
                        ),
                      );
                      return;
                    }
                    widget.onForgot(id);
                  },
            child: const Text('Forgot password?'),
          ),
        ],
      ),
    );
  }
}

class _SignUpForm extends StatefulWidget {
  const _SignUpForm({required this.busy, required this.onSubmit});

  final bool busy;
  final void Function(String email, String password) onSubmit;

  @override
  State<_SignUpForm> createState() => _SignUpFormState();
}

class _SignUpFormState extends State<_SignUpForm> {
  final _email = TextEditingController();
  final _password = TextEditingController();
  final _confirm = TextEditingController();
  final _formKey = GlobalKey<FormState>();

  @override
  void dispose() {
    _email.dispose();
    _password.dispose();
    _confirm.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    return Form(
      key: _formKey,
      child: ListView(
        padding: const EdgeInsets.symmetric(vertical: 8),
        children: [
          TextFormField(
            controller: _email,
            decoration: const InputDecoration(labelText: 'Email'),
            keyboardType: TextInputType.emailAddress,
            autofillHints: const [AutofillHints.email],
            validator: (v) =>
                (v == null || v.trim().isEmpty) ? 'Email is required.' : null,
          ),
          const SizedBox(height: 8),
          TextFormField(
            controller: _password,
            decoration: const InputDecoration(labelText: 'Password (min 6)'),
            obscureText: true,
            autofillHints: const [AutofillHints.newPassword],
            validator: (v) => (v == null || v.length < 6)
                ? 'Use at least 6 characters.'
                : null,
          ),
          const SizedBox(height: 8),
          TextFormField(
            controller: _confirm,
            decoration: const InputDecoration(labelText: 'Confirm password'),
            obscureText: true,
            validator: (v) =>
                v != _password.text ? 'Passwords do not match.' : null,
          ),
          const SizedBox(height: 12),
          FilledButton(
            onPressed: widget.busy
                ? null
                : () {
                    if (_formKey.currentState!.validate()) {
                      widget.onSubmit(_email.text.trim(), _password.text);
                    }
                  },
            child: const Text('Create account'),
          ),
        ],
      ),
    );
  }
}
