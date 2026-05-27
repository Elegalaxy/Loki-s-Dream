import 'package:cloud_firestore/cloud_firestore.dart';

/// User profile stored in Firestore at `users/{uid}` (PRD §7).
class UserProfile {
  final String uid;

  /// Unique, normalized handle (e.g., "loki_player"). Lowercased version is the
  /// document id in `usernames/{handleLower}`.
  final String handle;

  /// Free-form display name shown in UI. Not unique.
  final String displayName;

  /// User's email at time of profile creation. May change if they re-link.
  final String? email;

  /// Whether the linked email is verified (mirrors `FirebaseAuth.user.emailVerified`).
  /// Trusted actions (publishing worlds, reporting) require this true.
  final bool emailVerified;

  final DateTime? createdAt;
  final DateTime? updatedAt;

  /// When true (set in Firestore by support/admin), Settings shows a one-time
  /// migration prompt so the user links email/password and clears the flag.
  final bool needsLegacyAuthMigration;

  final DateTime? legacyAuthMigrationCompletedAt;

  /// Per-account default Gemini model id. Used by every Gemini story turn
  /// across all of this user's saves. Null when the user has never chosen a
  /// model (in which case `LlmPrefsStore`'s local default applies until they
  /// pick one in Settings).
  final String? defaultGeminiModelId;

  const UserProfile({
    required this.uid,
    required this.handle,
    required this.displayName,
    this.email,
    this.emailVerified = false,
    this.createdAt,
    this.updatedAt,
    this.needsLegacyAuthMigration = false,
    this.legacyAuthMigrationCompletedAt,
    this.defaultGeminiModelId,
  });

  factory UserProfile.fromMap(String uid, Map<String, dynamic> map) {
    return UserProfile(
      uid: uid,
      handle: (map['handle'] as String?) ?? '',
      displayName: (map['displayName'] as String?) ?? '',
      email: map['email'] as String?,
      emailVerified: (map['emailVerified'] as bool?) ?? false,
      createdAt: (map['createdAt'] as Timestamp?)?.toDate(),
      updatedAt: (map['updatedAt'] as Timestamp?)?.toDate(),
      needsLegacyAuthMigration:
          (map['needsLegacyAuthMigration'] as bool?) ?? false,
      legacyAuthMigrationCompletedAt:
          (map['legacyAuthMigrationCompletedAt'] as Timestamp?)?.toDate(),
      defaultGeminiModelId: map['defaultGeminiModelId'] as String?,
    );
  }

  Map<String, dynamic> toMap() => {
        'uid': uid,
        'handle': handle,
        'displayName': displayName,
        'email': email,
        'emailVerified': emailVerified,
        'needsLegacyAuthMigration': needsLegacyAuthMigration,
        'legacyAuthMigrationCompletedAt': legacyAuthMigrationCompletedAt,
        'defaultGeminiModelId': defaultGeminiModelId,
      };

  UserProfile copyWith({
    String? handle,
    String? displayName,
    String? email,
    bool? emailVerified,
    bool? needsLegacyAuthMigration,
    DateTime? legacyAuthMigrationCompletedAt,
    String? defaultGeminiModelId,
  }) {
    return UserProfile(
      uid: uid,
      handle: handle ?? this.handle,
      displayName: displayName ?? this.displayName,
      email: email ?? this.email,
      emailVerified: emailVerified ?? this.emailVerified,
      createdAt: createdAt,
      updatedAt: updatedAt,
      needsLegacyAuthMigration:
          needsLegacyAuthMigration ?? this.needsLegacyAuthMigration,
      legacyAuthMigrationCompletedAt: legacyAuthMigrationCompletedAt ??
          this.legacyAuthMigrationCompletedAt,
      defaultGeminiModelId:
          defaultGeminiModelId ?? this.defaultGeminiModelId,
    );
  }
}

/// Validates a handle per PRD §7. Returns an error string if invalid, or null
/// if valid.
String? validateHandle(String raw) {
  final trimmed = raw.trim();
  if (trimmed.isEmpty) return 'Handle is required.';
  if (trimmed.length < 3) return 'Handle must be at least 3 characters.';
  if (trimmed.length > 24) return 'Handle must be 24 characters or fewer.';
  final ok = RegExp(r'^[a-zA-Z0-9_]+$').hasMatch(trimmed);
  if (!ok) {
    return 'Handle may only contain letters, numbers, and underscores.';
  }
  return null;
}

/// Validates a display name. More permissive than handle.
String? validateDisplayName(String raw) {
  final trimmed = raw.trim();
  if (trimmed.isEmpty) return 'Display name is required.';
  if (trimmed.length > 40) return 'Display name must be 40 characters or fewer.';
  return null;
}
