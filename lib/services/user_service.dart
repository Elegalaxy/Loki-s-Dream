import 'package:cloud_firestore/cloud_firestore.dart';
import 'package:flutter/foundation.dart';

import '../models/user_profile.dart';

/// Thrown when a requested handle is already owned by another user.
class HandleTakenException implements Exception {
  final String handle;
  HandleTakenException(this.handle);
  @override
  String toString() => 'Handle "$handle" is already taken.';
}

/// Firestore operations for `users/{uid}` and `usernames/{handleLower}`
/// (PRD §7). Uses a transaction so two clients can never claim the same handle.
class UserService {
  UserService({FirebaseFirestore? firestore})
      : _db = firestore ?? FirebaseFirestore.instance;

  final FirebaseFirestore _db;

  CollectionReference<Map<String, dynamic>> get _users =>
      _db.collection('users');
  CollectionReference<Map<String, dynamic>> get _usernames =>
      _db.collection('usernames');

  Stream<UserProfile?> watchProfile(String uid) {
    return _users.doc(uid).snapshots().map((doc) {
      if (!doc.exists) return null;
      return UserProfile.fromMap(uid, doc.data() ?? const {});
    });
  }

  Future<UserProfile?> getProfile(String uid) async {
    final snap = await _users.doc(uid).get();
    if (!snap.exists) return null;
    return UserProfile.fromMap(uid, snap.data() ?? const {});
  }

  /// Atomically claims [handle] for [uid] and writes the initial profile.
  ///
  /// Throws [HandleTakenException] if the handle is already owned by a
  /// different user.
  Future<UserProfile> claimProfile({
    required String uid,
    required String handle,
    required String displayName,
    String? email,
    bool emailVerified = false,
  }) async {
    final handleLower = handle.trim().toLowerCase();
    final usernameRef = _usernames.doc(handleLower);
    final userRef = _users.doc(uid);

    debugPrint(
      '[UserService] claimProfile uid=$uid handle=$handle (lower=$handleLower)',
    );

    await _db.runTransaction((tx) async {
      final existing = await tx.get(usernameRef);
      if (existing.exists) {
        final ownerUid = existing.data()?['uid'] as String?;
        if (ownerUid != uid) {
          throw HandleTakenException(handle);
        }
      }
      tx.set(usernameRef, {
        'uid': uid,
        'email': email,
        'createdAt': FieldValue.serverTimestamp(),
        'releasedAt': null,
      });
      tx.set(userRef, {
        'uid': uid,
        'handle': handle,
        'displayName': displayName,
        'email': email,
        'emailVerified': emailVerified,
        'createdAt': FieldValue.serverTimestamp(),
        'updatedAt': FieldValue.serverTimestamp(),
      });
    });

    final saved = await getProfile(uid);
    return saved!;
  }

  /// Updates the free-form display name only. Handle is unaffected.
  Future<void> updateDisplayName({
    required String uid,
    required String displayName,
  }) async {
    debugPrint('[UserService] updateDisplayName uid=$uid -> $displayName');
    await _users.doc(uid).update({
      'displayName': displayName,
      'updatedAt': FieldValue.serverTimestamp(),
    });
  }

  /// Atomically changes the handle: releases the old `usernames/{old}` doc and
  /// claims the new one in a single transaction.
  Future<void> changeHandle({
    required String uid,
    required String oldHandle,
    required String newHandle,
  }) async {
    final oldLower = oldHandle.trim().toLowerCase();
    final newLower = newHandle.trim().toLowerCase();
    if (oldLower == newLower) return;

    final oldRef = _usernames.doc(oldLower);
    final newRef = _usernames.doc(newLower);
    final userRef = _users.doc(uid);

    debugPrint(
      '[UserService] changeHandle uid=$uid $oldHandle -> $newHandle',
    );

    await _db.runTransaction((tx) async {
      final newSnap = await tx.get(newRef);
      if (newSnap.exists) {
        final ownerUid = newSnap.data()?['uid'] as String?;
        if (ownerUid != uid) {
          throw HandleTakenException(newHandle);
        }
      }
      // Read the current email off the user doc so the new username doc
      // carries it forward (needed for handle-based sign-in lookup).
      final userSnap = await tx.get(userRef);
      final currentEmail = userSnap.data()?['email'] as String?;
      tx.set(newRef, {
        'uid': uid,
        'email': currentEmail,
        'createdAt': FieldValue.serverTimestamp(),
        'releasedAt': null,
      });
      tx.set(oldRef, {
        'uid': null,
        'email': null,
        'releasedAt': FieldValue.serverTimestamp(),
      }, SetOptions(merge: true));
      tx.update(userRef, {
        'handle': newHandle,
        'updatedAt': FieldValue.serverTimestamp(),
      });
    });
  }

  /// Resolves a handle to the email address of its owner, used by the
  /// "sign in with handle" flow. Returns `null` when the handle doesn't
  /// exist or has no cached email yet (pre-migration accounts).
  ///
  /// This read is intentionally allowed for logged-out clients by
  /// firestore.rules (`usernames/*` `allow get: if true`). Only `get` is
  /// public — `list` still requires auth — so an attacker must already know
  /// a handle to learn the email.
  Future<String?> resolveEmailForHandle(String handle) async {
    final handleLower = handle.trim().toLowerCase();
    if (handleLower.isEmpty) return null;
    debugPrint('[UserService] resolveEmailForHandle handle=$handleLower');
    try {
      final snap = await _usernames.doc(handleLower).get();
      if (!snap.exists) {
        debugPrint('[UserService] resolveEmailForHandle -> no such handle');
        return null;
      }
      final data = snap.data();
      final email = data?['email'] as String?;
      final uid = data?['uid'] as String?;
      debugPrint(
        '[UserService] resolveEmailForHandle -> uid=$uid hasEmail=${email != null}',
      );
      if (email == null || email.isEmpty) return null;
      return email;
    } catch (e) {
      debugPrint('[UserService] resolveEmailForHandle failed: $e');
      return null;
    }
  }

  /// Best-effort backfill: after a successful email/password sign-in, mirror
  /// the current FirebaseAuth email into `usernames/{handleLower}.email` so
  /// the next handle-login works.
  ///
  /// Reads the profile to find the user's handle, then writes the email with
  /// `merge: true`. Idempotent. Swallows errors — login should not fail just
  /// because the cache write failed.
  Future<void> syncUsernameEmailFromAuth({
    required String uid,
    required String email,
  }) async {
    try {
      final profile = await getProfile(uid);
      if (profile == null) {
        debugPrint(
          '[UserService] syncUsernameEmailFromAuth: no profile for uid=$uid',
        );
        return;
      }
      final handleLower = profile.handle.trim().toLowerCase();
      if (handleLower.isEmpty) return;
      debugPrint(
        '[UserService] syncUsernameEmailFromAuth uid=$uid handle=$handleLower',
      );
      await _usernames.doc(handleLower).set(
        {'email': email},
        SetOptions(merge: true),
      );
    } catch (e) {
      debugPrint('[UserService] syncUsernameEmailFromAuth failed: $e');
    }
  }

  /// Syncs the cached `emailVerified` flag from FirebaseAuth into the profile.
  Future<void> syncEmailVerified({
    required String uid,
    required bool verified,
  }) async {
    debugPrint('[UserService] syncEmailVerified uid=$uid verified=$verified');
    await _users.doc(uid).update({
      'emailVerified': verified,
      'updatedAt': FieldValue.serverTimestamp(),
    });
  }

  /// Writes the per-account Gemini model id used by every story turn.
  /// `LlmPrefsStore` is updated in parallel by the caller so the in-memory
  /// cache reflects the new value immediately.
  Future<void> updateDefaultGeminiModel({
    required String uid,
    required String modelId,
  }) async {
    debugPrint(
      '[UserService] updateDefaultGeminiModel uid=$uid -> $modelId',
    );
    await _users.doc(uid).update({
      'defaultGeminiModelId': modelId,
      'updatedAt': FieldValue.serverTimestamp(),
    });
  }

  /// Clears [UserProfile.needsLegacyAuthMigration] after the user finished the
  /// in-app migration (e.g. linked email/password). Safe to call once per user.
  Future<void> markLegacyAuthMigrationComplete(String uid) async {
    debugPrint('[UserService] markLegacyAuthMigrationComplete uid=$uid');
    await _users.doc(uid).update({
      'needsLegacyAuthMigration': false,
      'legacyAuthMigrationCompletedAt': FieldValue.serverTimestamp(),
      'updatedAt': FieldValue.serverTimestamp(),
    });
  }
}
