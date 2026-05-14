import 'package:firebase_auth/firebase_auth.dart';
import 'package:flutter/foundation.dart';

/// Wrapper around Firebase Auth supporting Google and Email/Password (PRD §7).
///
/// Anonymous sign-in was removed in Stage 3. Users must sign in with a real
/// provider before any session/world data is accessed.
class AuthService {
  AuthService({FirebaseAuth? auth}) : _auth = auth ?? FirebaseAuth.instance;

  final FirebaseAuth _auth;

  User? get currentUser => _auth.currentUser;

  /// Emits the current user, including refreshes triggered by
  /// reload()/sendEmailVerification(). Use this in the auth gate.
  Stream<User?> get userChanges => _auth.userChanges();

  // ---------------------------------------------------------------------------
  // Google
  // ---------------------------------------------------------------------------

  /// Web-only Google sign-in via Firebase Auth popup.
  ///
  /// Mobile flow requires the `google_sign_in` package and is intentionally
  /// out-of-scope for the MVP (web-first). The button on the sign-in screen
  /// is hidden on non-web platforms.
  Future<UserCredential> signInWithGoogleWeb() async {
    if (!kIsWeb) {
      throw UnsupportedError(
        'Google sign-in is currently web-only. Use Email/Password on this platform.',
      );
    }
    debugPrint('[AuthService] signInWithGoogleWeb (popup)');
    final provider = GoogleAuthProvider();
    provider.addScope('email');
    return _auth.signInWithPopup(provider);
  }

  // ---------------------------------------------------------------------------
  // Email / Password
  // ---------------------------------------------------------------------------

  Future<UserCredential> signInWithEmail({
    required String email,
    required String password,
  }) async {
    debugPrint('[AuthService] signInWithEmail email=$email');
    return _auth.signInWithEmailAndPassword(email: email, password: password);
  }

  /// Creates an account and sends a verification email immediately. Profile
  /// (handle/displayName) is collected after sign-up by [ProfileSetupScreen].
  Future<UserCredential> signUpWithEmail({
    required String email,
    required String password,
  }) async {
    debugPrint('[AuthService] signUpWithEmail email=$email');
    final cred = await _auth.createUserWithEmailAndPassword(
      email: email,
      password: password,
    );
    try {
      await cred.user?.sendEmailVerification();
    } catch (e) {
      debugPrint('[AuthService] sendEmailVerification at signup failed: $e');
    }
    return cred;
  }

  Future<void> sendPasswordReset(String email) async {
    debugPrint('[AuthService] sendPasswordReset email=$email');
    await _auth.sendPasswordResetEmail(email: email);
  }

  Future<void> resendEmailVerification() async {
    final user = _auth.currentUser;
    if (user == null) return;
    debugPrint('[AuthService] resendEmailVerification uid=${user.uid}');
    await user.sendEmailVerification();
  }

  /// Reloads the current user to refresh `emailVerified` after they click the
  /// link in their inbox.
  Future<bool> reloadAndCheckVerified() async {
    final user = _auth.currentUser;
    if (user == null) return false;
    await user.reload();
    final refreshed = _auth.currentUser;
    final verified = refreshed?.emailVerified ?? false;
    debugPrint('[AuthService] reloadAndCheckVerified -> $verified');
    return verified;
  }

  // ---------------------------------------------------------------------------
  // Sign-out
  // ---------------------------------------------------------------------------

  Future<void> signOut() async {
    debugPrint('[AuthService] signOut');
    await _auth.signOut();
  }

  // ---------------------------------------------------------------------------
  // Multi-provider (link Google account ↔ email/password)
  // ---------------------------------------------------------------------------

  /// Whether this user can already sign in with email + password.
  bool userHasPasswordProvider(User user) {
    final has = user.providerData.any(
      (p) => p.providerId == EmailAuthProvider.PROVIDER_ID,
    );
    debugPrint('[AuthService] userHasPasswordProvider uid=${user.uid} -> $has');
    return has;
  }

  /// Web-only: re-authenticate with Google (e.g. before linking credentials).
  Future<void> reauthenticateWithGoogleWeb() async {
    if (!kIsWeb) {
      throw UnsupportedError(
        'Google re-auth is web-only on this build.',
      );
    }
    final user = _auth.currentUser;
    if (user == null) throw StateError('Not signed in.');
    debugPrint('[AuthService] reauthenticateWithGoogleWeb uid=${user.uid}');
    final provider = GoogleAuthProvider()..addScope('email');
    await user.reauthenticateWithPopup(provider);
  }

  /// Links email/password to the **current** user (e.g. after Google sign-in).
  ///
  /// [email] defaults to [User.email]. Throws if the account has no email.
  /// On `requires-recent-login`, performs one Google re-auth (web) and retries.
  Future<void> linkEmailPasswordToCurrentUser({
    required String password,
    String? email,
  }) async {
    final user = _auth.currentUser;
    if (user == null) throw StateError('Not signed in.');
    final resolved = (email ?? user.email)?.trim();
    if (resolved == null || resolved.isEmpty) {
      throw StateError('No email on this account; cannot link a password.');
    }
    debugPrint(
      '[AuthService] linkEmailPasswordToCurrentUser uid=${user.uid} email=$resolved',
    );

    Future<void> attempt() async {
      final cred = EmailAuthProvider.credential(
        email: resolved,
        password: password,
      );
      await user.linkWithCredential(cred);
      await user.reload();
      debugPrint(
        '[AuthService] linkEmailPassword linked; providers=${_auth.currentUser?.providerData.map((p) => p.providerId).toList()}',
      );
    }

    try {
      await attempt();
    } on FirebaseAuthException catch (e) {
      if (e.code == 'requires-recent-login' && kIsWeb) {
        debugPrint(
          '[AuthService] linkEmailPassword requires-recent-login; reauth then retry',
        );
        await reauthenticateWithGoogleWeb();
        await attempt();
      } else {
        rethrow;
      }
    }
  }
}
