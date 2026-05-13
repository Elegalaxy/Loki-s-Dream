import 'package:firebase_auth/firebase_auth.dart';
import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../models/user_profile.dart';
import '../services/auth_service.dart';
import '../services/user_service.dart';

/// Shown by the auth gate when a user is signed in but has no `users/{uid}`
/// document yet (PRD §7). Collects unique handle + free-form display name.
class ProfileSetupScreen extends StatefulWidget {
  const ProfileSetupScreen({super.key, required this.user});

  final User user;

  @override
  State<ProfileSetupScreen> createState() => _ProfileSetupScreenState();
}

class _ProfileSetupScreenState extends State<ProfileSetupScreen> {
  final _handle = TextEditingController();
  final _displayName = TextEditingController();
  final _formKey = GlobalKey<FormState>();

  bool _busy = false;
  String? _error;

  @override
  void initState() {
    super.initState();
    final fromAuth = widget.user.displayName ?? '';
    if (fromAuth.isNotEmpty) {
      _displayName.text = fromAuth;
    }
  }

  @override
  void dispose() {
    _handle.dispose();
    _displayName.dispose();
    super.dispose();
  }

  Future<void> _submit() async {
    if (!_formKey.currentState!.validate()) return;
    final users = context.read<UserService>();
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      await users.claimProfile(
        uid: widget.user.uid,
        handle: _handle.text.trim(),
        displayName: _displayName.text.trim(),
        email: widget.user.email,
        emailVerified: widget.user.emailVerified,
      );
      debugPrint('[ProfileSetup] Profile claimed for ${widget.user.uid}');
    } on HandleTakenException catch (e) {
      setState(() => _error = e.toString());
    } catch (e) {
      debugPrint('[ProfileSetup] Error: $e');
      setState(() => _error = 'Could not save profile: $e');
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final auth = context.read<AuthService>();
    return Scaffold(
      appBar: AppBar(
        title: const Text('Create your profile'),
        actions: [
          TextButton(
            onPressed: _busy ? null : auth.signOut,
            child: const Text('Sign out'),
          ),
        ],
      ),
      body: SafeArea(
        child: Center(
          child: ConstrainedBox(
            constraints: const BoxConstraints(maxWidth: 420),
            child: SingleChildScrollView(
              padding: const EdgeInsets.all(24),
              child: Form(
                key: _formKey,
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.stretch,
                  children: [
                    Text(
                      'Pick a handle and a display name.',
                      style: theme.textTheme.titleMedium,
                    ),
                    const SizedBox(height: 4),
                    Text(
                      'Your handle is permanent and cannot be changed later. '
                      'Your display name can be updated anytime in Settings.',
                      style: theme.textTheme.bodySmall,
                    ),
                    const SizedBox(height: 20),
                    TextFormField(
                      controller: _handle,
                      decoration: const InputDecoration(
                        labelText: 'Handle',
                        prefixText: '@',
                        helperText:
                            '3–24 chars, letters / numbers / underscores',
                      ),
                      validator: (v) => validateHandle(v ?? ''),
                      autofillHints: const [AutofillHints.username],
                    ),
                    const SizedBox(height: 12),
                    TextFormField(
                      controller: _displayName,
                      decoration: const InputDecoration(
                        labelText: 'Display name',
                      ),
                      validator: (v) => validateDisplayName(v ?? ''),
                    ),
                    const SizedBox(height: 20),
                    FilledButton(
                      onPressed: _busy ? null : _submit,
                      child: _busy
                          ? const SizedBox(
                              height: 16,
                              width: 16,
                              child: CircularProgressIndicator(strokeWidth: 2),
                            )
                          : const Text('Continue'),
                    ),
                    if (_error != null) ...[
                      const SizedBox(height: 12),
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
      ),
    );
  }
}
