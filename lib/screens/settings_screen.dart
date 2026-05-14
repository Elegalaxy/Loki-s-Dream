import 'package:firebase_auth/firebase_auth.dart';
import 'package:flutter/foundation.dart';
import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../models/game_options.dart';
import '../models/gemini_model_option.dart';
import '../models/session.dart';
import '../models/user_profile.dart';
import '../providers/session_provider.dart';
import '../services/auth_service.dart';
import '../services/user_service.dart';
import '../services/world_service.dart';

class SettingsScreen extends StatelessWidget {
  const SettingsScreen({super.key});

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: const Text('Settings')),
      body: Consumer<SessionProvider>(
        builder: (context, provider, _) {
          final session = provider.session;
          if (session == null) {
            return const Center(child: CircularProgressIndicator());
          }
          final selectedId = session.settings.modelId;
          final isProcessing = session.status == SessionStatus.processingAction;

          return ListView(
            padding: const EdgeInsets.all(16),
            children: [
              Text(
                'Difficulty',
                style: Theme.of(context).textTheme.titleMedium,
              ),
              const SizedBox(height: 4),
              Text(
                'How harsh the world is. Changeable any time; takes effect from your next turn.',
                style: Theme.of(context).textTheme.bodySmall,
              ),
              const SizedBox(height: 12),
              _DifficultyRow(
                current: session.gameOptions.difficulty,
                disabled: isProcessing,
                onSelect: (d) => provider.updateDifficulty(d),
              ),
              const Divider(height: 32),
              Text(
                'Locked for this run',
                style: Theme.of(context).textTheme.titleMedium,
              ),
              const SizedBox(height: 8),
              _LockedRow(
                label: 'Death Model',
                value: _capitalize(session.gameOptions.deathModel.name),
              ),
              _LockedRow(
                label: 'Lethal Warning',
                value: _capitalize(session.gameOptions.lethalWarning.name),
              ),
              Padding(
                padding: const EdgeInsets.only(top: 4),
                child: Text(
                  'Use "New Game" (top-right) to change locked options for the next run.',
                  style: Theme.of(context).textTheme.bodySmall,
                ),
              ),
              const Divider(height: 32),
              Text(
                'Story Model',
                style: Theme.of(context).textTheme.titleMedium,
              ),
              const SizedBox(height: 4),
              Text(
                'Choose which Gemini model writes your next turn. You can change this any time; the next turn will use the new model.',
                style: Theme.of(context).textTheme.bodySmall,
              ),
              const SizedBox(height: 16),
              for (final option in GeminiModelCatalog.options)
                _ModelCard(
                  option: option,
                  selected: option.id == selectedId,
                  disabled: isProcessing,
                  onSelect: () => provider.updateModel(option.id),
                ),
              const Divider(height: 32),
              Text(
                'Account',
                style: Theme.of(context).textTheme.titleMedium,
              ),
              const SizedBox(height: 8),
              const _AccountSection(),
              const Divider(height: 32),
              Text(
                'Advanced',
                style: Theme.of(context).textTheme.titleMedium,
              ),
              const SizedBox(height: 8),
              const _AdvancedSection(),
            ],
          );
        },
      ),
    );
  }
}

/// Settings → Advanced: seeding curated preset worlds (PRD Stage 4).
class _AdvancedSection extends StatefulWidget {
  const _AdvancedSection();

  @override
  State<_AdvancedSection> createState() => _AdvancedSectionState();
}

class _AdvancedSectionState extends State<_AdvancedSection> {
  bool _busy = false;
  String? _lastResult;

  Future<void> _seed(BuildContext context) async {
    final auth = context.read<AuthService>();
    final users = context.read<UserService>();
    final worlds = context.read<WorldService>();
    final user = auth.currentUser;
    if (user == null) return;

    setState(() {
      _busy = true;
      _lastResult = null;
    });
    try {
      final profile = await users.getProfile(user.uid);
      if (profile == null) {
        setState(() => _lastResult = 'No profile found; cannot seed.');
        return;
      }
      final res = await worlds.seedPresets(profile);
      setState(() => _lastResult =
          'Seeded: ${res.written} new, ${res.skipped} already existed (versions refreshed).');
    } catch (e) {
      debugPrint('[Settings] seedPresets failed: $e');
      setState(() => _lastResult = 'Seed failed: $e');
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Text(
          'Seed the 5 curated preset worlds into Firestore. Safe to re-run — '
          'world docs are not overwritten; version content is refreshed in case '
          'preset text was edited.',
          style: theme.textTheme.bodySmall,
        ),
        const SizedBox(height: 8),
        OutlinedButton.icon(
          onPressed: _busy ? null : () => _seed(context),
          icon: _busy
              ? const SizedBox(
                  width: 16,
                  height: 16,
                  child: CircularProgressIndicator(strokeWidth: 2),
                )
              : const Icon(Icons.cloud_upload_outlined),
          label: const Text('Seed preset worlds (idempotent)'),
        ),
        if (_lastResult != null) ...[
          const SizedBox(height: 8),
          Text(_lastResult!, style: theme.textTheme.bodySmall),
        ],
      ],
    );
  }
}

/// Account block: display name, handle, email verification status, sign-out.
class _AccountSection extends StatefulWidget {
  const _AccountSection();

  @override
  State<_AccountSection> createState() => _AccountSectionState();
}

class _AccountSectionState extends State<_AccountSection> {
  bool _migrationBusy = false;

  @override
  Widget build(BuildContext context) {
    final auth = context.read<AuthService>();
    final users = context.read<UserService>();
    return StreamBuilder<User?>(
      stream: auth.userChanges,
      builder: (context, authSnap) {
        final user = authSnap.data ?? auth.currentUser;
        if (user == null) {
          return const Text('Not signed in.');
        }
        return StreamBuilder<UserProfile?>(
          stream: users.watchProfile(user.uid),
          builder: (context, snap) {
            final profile = snap.data;
            final theme = Theme.of(context);
            final hasPassword = auth.userHasPasswordProvider(user);
            final seen = <String>{};
            final methodLabels = <String>[];
            for (final p in user.providerData) {
              if (seen.add(p.providerId)) {
                methodLabels.add(_providerLabel(p.providerId));
              }
            }
            final methodsText =
                methodLabels.isEmpty ? '—' : methodLabels.join(', ');

            return Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                if (profile?.needsLegacyAuthMigration == true) ...[
                  Card(
                    color: theme.colorScheme.errorContainer.withValues(
                      alpha: 0.35,
                    ),
                    child: Padding(
                      padding: const EdgeInsets.all(12),
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.stretch,
                        children: [
                          Text(
                            'Account migration',
                            style: theme.textTheme.titleSmall?.copyWith(
                              fontWeight: FontWeight.w600,
                            ),
                          ),
                          const SizedBox(height: 6),
                          Text(
                            'Your profile is marked for a one-time migration. '
                            'Add an email/password sign-in below if you have not '
                            'already, then tap Complete migration. This button '
                            'can only be used once.',
                            style: theme.textTheme.bodySmall,
                          ),
                          const SizedBox(height: 10),
                          FilledButton(
                            onPressed: _migrationBusy || !hasPassword
                                ? null
                                : () => _completeLegacyMigration(
                                      context,
                                      auth,
                                      users,
                                      user.uid,
                                    ),
                            child: _migrationBusy
                                ? const SizedBox(
                                    height: 20,
                                    width: 20,
                                    child: CircularProgressIndicator(
                                      strokeWidth: 2,
                                    ),
                                  )
                                : const Text('Complete migration'),
                          ),
                        ],
                      ),
                    ),
                  ),
                  const SizedBox(height: 12),
                ],
                _AccountRow(
                  label: 'Display name',
                  value: profile?.displayName ?? '—',
                  actionLabel: 'Edit',
                  onAction: profile == null
                      ? null
                      : () => _showEditDisplayNameDialog(
                            context,
                            users,
                            profile,
                          ),
                ),
                _LockedRow(
                  label: 'Handle',
                  value: profile == null ? '—' : '@${profile.handle}',
                ),
                _AccountRow(label: 'Email', value: user.email ?? '—'),
                _LockedRow(
                  label: 'Sign-in methods',
                  value: methodsText,
                ),
                if (user.email != null &&
                    user.email!.trim().isNotEmpty &&
                    !hasPassword) ...[
                  const SizedBox(height: 8),
                  OutlinedButton.icon(
                    onPressed: () => _showAddPasswordDialog(context, auth),
                    icon: const Icon(Icons.password_outlined),
                    label: const Text('Add email/password sign-in'),
                  ),
                  Text(
                    kIsWeb
                        ? 'Use the same email as your account. After linking, '
                            'you can sign in with email and password on any device.'
                        : 'Use the same email as your account. You can then '
                            'sign in with email and password.',
                    style: theme.textTheme.bodySmall,
                  ),
                ],
                _AccountRow(
                  label: 'Email verified',
                  value: user.emailVerified ? 'Yes' : 'No',
                  actionLabel: user.emailVerified ? null : 'Resend',
                  onAction: user.emailVerified
                      ? null
                      : () => _resendVerification(context, auth, users, user),
                ),
                const SizedBox(height: 12),
                OutlinedButton.icon(
                  onPressed: () => auth.signOut(),
                  icon: const Icon(Icons.logout),
                  label: const Text('Sign out'),
                ),
              ],
            );
          },
        );
      },
    );
  }

  Future<void> _completeLegacyMigration(
    BuildContext context,
    AuthService auth,
    UserService users,
    String uid,
  ) async {
    debugPrint('[Settings] legacy migration complete tapped uid=$uid');
    setState(() => _migrationBusy = true);
    try {
      await users.markLegacyAuthMigrationComplete(uid);
      if (!context.mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('Migration completed.')),
      );
    } catch (e) {
      debugPrint('[Settings] markLegacyAuthMigrationComplete failed: $e');
      if (!context.mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(content: Text('Migration failed: $e')),
      );
    } finally {
      if (mounted) setState(() => _migrationBusy = false);
    }
  }

  Future<void> _showAddPasswordDialog(
    BuildContext context,
    AuthService auth,
  ) async {
    final user = auth.currentUser;
    if (user == null) return;
    final email = user.email?.trim() ?? '';
    if (email.isEmpty) {
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(
          content: Text('This account has no email; password sign-in cannot be added.'),
        ),
      );
      return;
    }

    final pass = TextEditingController();
    final confirm = TextEditingController();
    final formKey = GlobalKey<FormState>();
    String? error;
    bool busy = false;

    final ok = await showDialog<bool>(
      context: context,
      builder: (ctx) => StatefulBuilder(
        builder: (ctx, setLocal) => AlertDialog(
          title: const Text('Add email/password sign-in'),
          content: Form(
            key: formKey,
            child: Column(
              mainAxisSize: MainAxisSize.min,
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                Text('Password will be linked to:', style: Theme.of(ctx).textTheme.bodySmall),
                const SizedBox(height: 4),
                Text(email, style: Theme.of(ctx).textTheme.bodyMedium),
                const SizedBox(height: 12),
                TextFormField(
                  controller: pass,
                  obscureText: true,
                  decoration: const InputDecoration(labelText: 'New password (min 6)'),
                  validator: (v) => (v == null || v.length < 6)
                      ? 'Use at least 6 characters.'
                      : null,
                ),
                const SizedBox(height: 8),
                TextFormField(
                  controller: confirm,
                  obscureText: true,
                  decoration: const InputDecoration(labelText: 'Confirm password'),
                  validator: (v) =>
                      v != pass.text ? 'Passwords do not match.' : null,
                ),
                if (error != null)
                  Padding(
                    padding: const EdgeInsets.only(top: 8),
                    child: Text(
                      error!,
                      style: TextStyle(color: Theme.of(ctx).colorScheme.error),
                    ),
                  ),
              ],
            ),
          ),
          actions: [
            TextButton(
              onPressed: busy ? null : () => Navigator.of(ctx).pop(false),
              child: const Text('Cancel'),
            ),
            FilledButton(
              onPressed: busy
                  ? null
                  : () async {
                      if (!formKey.currentState!.validate()) return;
                      setLocal(() {
                        busy = true;
                        error = null;
                      });
                      try {
                        debugPrint(
                          '[Settings] linkEmailPassword tap uid=${user.uid}',
                        );
                        await auth.linkEmailPasswordToCurrentUser(
                          password: pass.text,
                        );
                        if (ctx.mounted) Navigator.of(ctx).pop(true);
                      } on FirebaseAuthException catch (e) {
                        debugPrint(
                          '[Settings] linkEmailPassword FirebaseAuthException ${e.code}',
                        );
                        setLocal(() {
                          busy = false;
                          error = _humanizeLinkAuthError(e);
                        });
                      } catch (e) {
                        debugPrint('[Settings] linkEmailPassword error: $e');
                        setLocal(() {
                          busy = false;
                          error = e.toString();
                        });
                      }
                    },
              child: const Text('Link password'),
            ),
          ],
        ),
      ),
    );

    pass.dispose();
    confirm.dispose();

    if (ok == true && context.mounted) {
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(
          content: Text('Password linked. You can sign in with email next time.'),
        ),
      );
    }
  }

  Future<void> _showEditDisplayNameDialog(
    BuildContext context,
    UserService users,
    UserProfile profile,
  ) async {
    final controller = TextEditingController(text: profile.displayName);
    final formKey = GlobalKey<FormState>();
    String? error;
    bool busy = false;
    final updated = await showDialog<bool>(
      context: context,
      builder: (ctx) => StatefulBuilder(
        builder: (ctx, setState) => AlertDialog(
          title: const Text('Edit display name'),
          content: Form(
            key: formKey,
            child: Column(
              mainAxisSize: MainAxisSize.min,
              children: [
                TextFormField(
                  controller: controller,
                  decoration: const InputDecoration(labelText: 'Display name'),
                  validator: (v) => validateDisplayName(v ?? ''),
                ),
                if (error != null)
                  Padding(
                    padding: const EdgeInsets.only(top: 8),
                    child: Text(error!,
                        style: TextStyle(color: Theme.of(ctx).colorScheme.error)),
                  ),
              ],
            ),
          ),
          actions: [
            TextButton(
              onPressed: busy ? null : () => Navigator.of(ctx).pop(false),
              child: const Text('Cancel'),
            ),
            FilledButton(
              onPressed: busy
                  ? null
                  : () async {
                      if (!formKey.currentState!.validate()) return;
                      setState(() => busy = true);
                      try {
                        await users.updateDisplayName(
                          uid: profile.uid,
                          displayName: controller.text.trim(),
                        );
                        if (ctx.mounted) Navigator.of(ctx).pop(true);
                      } catch (e) {
                        setState(() {
                          busy = false;
                          error = e.toString();
                        });
                      }
                    },
              child: const Text('Save'),
            ),
          ],
        ),
      ),
    );
    if (updated == true && context.mounted) {
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('Display name updated.')),
      );
    }
  }

  Future<void> _resendVerification(
    BuildContext context,
    AuthService auth,
    UserService users,
    User user,
  ) async {
    try {
      await auth.resendEmailVerification();
      if (!context.mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(content: Text('Verification email sent to ${user.email}.')),
      );
      // Best-effort refresh after a short delay so the user sees the flag flip
      // if they click the link quickly.
      Future.delayed(const Duration(seconds: 8), () async {
        final verified = await auth.reloadAndCheckVerified();
        if (verified) {
          try {
            await users.syncEmailVerified(uid: user.uid, verified: true);
          } catch (e) {
            debugPrint('[Settings] syncEmailVerified failed: $e');
          }
        }
      });
    } catch (e) {
      if (!context.mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(content: Text('Could not send: $e')),
      );
    }
  }
}

class _AccountRow extends StatelessWidget {
  const _AccountRow({
    required this.label,
    required this.value,
    this.actionLabel,
    this.onAction,
  });

  final String label;
  final String value;
  final String? actionLabel;
  final VoidCallback? onAction;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    return Padding(
      padding: const EdgeInsets.symmetric(vertical: 4),
      child: Row(
        children: [
          SizedBox(width: 120, child: Text(label, style: theme.textTheme.bodyMedium)),
          Expanded(
            child: Text(
              value,
              style: theme.textTheme.bodyMedium,
              overflow: TextOverflow.ellipsis,
            ),
          ),
          if (actionLabel != null)
            TextButton(onPressed: onAction, child: Text(actionLabel!)),
        ],
      ),
    );
  }
}

class _ModelCard extends StatelessWidget {
  const _ModelCard({
    required this.option,
    required this.selected,
    required this.disabled,
    required this.onSelect,
  });

  final GeminiModelOption option;
  final bool selected;
  final bool disabled;
  final VoidCallback onSelect;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    return Card(
      margin: const EdgeInsets.only(bottom: 12),
      shape: RoundedRectangleBorder(
        side: BorderSide(
          color: selected ? theme.colorScheme.primary : theme.dividerColor,
          width: selected ? 2 : 1,
        ),
        borderRadius: BorderRadius.circular(12),
      ),
      child: InkWell(
        onTap: disabled ? null : onSelect,
        borderRadius: BorderRadius.circular(12),
        child: Padding(
          padding: const EdgeInsets.all(16),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Row(
                children: [
                  Icon(
                    selected
                        ? Icons.radio_button_checked
                        : Icons.radio_button_unchecked,
                    color: selected ? theme.colorScheme.primary : null,
                  ),
                  const SizedBox(width: 12),
                  Expanded(
                    child: Text(
                      option.displayName,
                      style: theme.textTheme.titleMedium,
                    ),
                  ),
                ],
              ),
              const SizedBox(height: 4),
              Padding(
                padding: const EdgeInsets.symmetric(horizontal: 12),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(option.shortDescription),
                    const SizedBox(height: 6),
                    Text(
                      'Best for: ${option.bestFor}',
                      style: theme.textTheme.bodySmall?.copyWith(
                        fontStyle: FontStyle.italic,
                      ),
                    ),
                    const SizedBox(height: 12),
                    Wrap(
                      spacing: 16,
                      runSpacing: 8,
                      children: [
                        _IndicatorRow(label: 'Speed', level: option.speed),
                        _IndicatorRow(label: 'Quality', level: option.quality),
                        _IndicatorRow(label: 'Cost', level: option.cost),
                      ],
                    ),
                  ],
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}

class _IndicatorRow extends StatelessWidget {
  const _IndicatorRow({required this.label, required this.level});

  final String label;
  final int level; // 1..3

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    return Row(
      mainAxisSize: MainAxisSize.min,
      children: [
        Text('$label: ', style: theme.textTheme.bodySmall),
        for (int i = 1; i <= 3; i++)
          Padding(
            padding: const EdgeInsets.symmetric(horizontal: 1),
            child: Icon(
              i <= level ? Icons.circle : Icons.circle_outlined,
              size: 12,
              color: i <= level
                  ? theme.colorScheme.primary
                  : theme.disabledColor,
            ),
          ),
      ],
    );
  }
}

class _DifficultyRow extends StatelessWidget {
  const _DifficultyRow({
    required this.current,
    required this.disabled,
    required this.onSelect,
  });

  final Difficulty current;
  final bool disabled;
  final ValueChanged<Difficulty> onSelect;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    return Wrap(
      spacing: 8,
      runSpacing: 8,
      children: [
        for (final d in Difficulty.values)
          ChoiceChip(
            label: Text(_capitalize(d.name)),
            selected: d == current,
            onSelected: disabled ? null : (_) => onSelect(d),
            selectedColor: theme.colorScheme.primaryContainer,
          ),
      ],
    );
  }
}

class _LockedRow extends StatelessWidget {
  const _LockedRow({required this.label, required this.value});

  final String label;
  final String value;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    return Padding(
      padding: const EdgeInsets.symmetric(vertical: 4),
      child: Row(
        children: [
          Icon(Icons.lock_outline, size: 16, color: theme.disabledColor),
          const SizedBox(width: 8),
          Text(label, style: theme.textTheme.bodyMedium),
          const Spacer(),
          Text(value, style: theme.textTheme.bodyMedium),
        ],
      ),
    );
  }
}

String _capitalize(String s) =>
    s.isEmpty ? s : s[0].toUpperCase() + s.substring(1);

String _providerLabel(String providerId) {
  if (providerId == GoogleAuthProvider.PROVIDER_ID) return 'Google';
  if (providerId == EmailAuthProvider.PROVIDER_ID) return 'Email/password';
  return providerId;
}

String _humanizeLinkAuthError(FirebaseAuthException e) {
  switch (e.code) {
    case 'provider-already-linked':
      return 'Email/password is already enabled for this account.';
    case 'credential-already-in-use':
      return 'That email/password is already linked to a different account.';
    case 'weak-password':
      return 'Password is too weak (use at least 6 characters).';
    case 'invalid-email':
      return 'That email address is invalid.';
    case 'requires-recent-login':
      return 'For security, sign out and sign in again, then retry.';
    case 'network-request-failed':
      return 'Network error. Check your connection.';
    default:
      return e.message ?? e.code;
  }
}
