import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../models/choice.dart';
import '../models/game_options.dart';
import '../models/session.dart';
import '../providers/session_provider.dart';

/// Bottom panel: choice buttons + (disabled) custom input.
/// Choice buttons honor the save's [LethalWarning] setting (PRD §11.3).
class InteractionZone extends StatelessWidget {
  const InteractionZone({super.key, required this.session});

  final Session session;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final isProcessing = session.status == SessionStatus.processingAction;
    final warning = session.gameOptions.lethalWarning;

    return Container(
      padding: const EdgeInsets.all(16),
      decoration: BoxDecoration(
        color: theme.colorScheme.surfaceContainerHighest,
        border: Border(top: BorderSide(color: theme.dividerColor)),
      ),
      child: Column(
        mainAxisSize: MainAxisSize.min,
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          if (isProcessing) ...[
            const LinearProgressIndicator(),
            const SizedBox(height: 8),
            Text(
              'The Game Master is weaving the next moment...',
              style: theme.textTheme.bodySmall,
              textAlign: TextAlign.center,
            ),
            const SizedBox(height: 8),
          ],
          Wrap(
            spacing: 8,
            runSpacing: 8,
            children: [
              for (final choice in session.currentScene.choices)
                _ChoiceButton(
                  choice: choice,
                  disabled: isProcessing,
                  lethalWarning: warning,
                ),
            ],
          ),
          const SizedBox(height: 12),
          TextField(
            enabled: false,
            decoration: InputDecoration(
              hintText: 'Custom actions unlock after the Judge stage...',
              border: const OutlineInputBorder(),
              filled: true,
              fillColor: theme.colorScheme.surface,
            ),
          ),
        ],
      ),
    );
  }
}

class _ChoiceButton extends StatelessWidget {
  const _ChoiceButton({
    required this.choice,
    required this.disabled,
    required this.lethalWarning,
  });

  final Choice choice;
  final bool disabled;
  final LethalWarning lethalWarning;

  bool get _isLethal => choice.dangerLevel == DangerLevel.lethal;
  bool get _showIcon =>
      _isLethal && lethalWarning != LethalWarning.none;
  bool get _needsConfirmation =>
      _isLethal && lethalWarning == LethalWarning.explicit;

  Future<void> _onTap(BuildContext context) async {
    if (_needsConfirmation) {
      final confirmed = await showDialog<bool>(
        context: context,
        builder: (ctx) => AlertDialog(
          icon: const Icon(Icons.warning_amber, size: 36, color: Colors.redAccent),
          title: const Text('This may kill you'),
          content: Text(
            '"${choice.text}" is judged as a likely lethal action. Proceed?',
          ),
          actions: [
            TextButton(
              onPressed: () => Navigator.of(ctx).pop(false),
              child: const Text('Reconsider'),
            ),
            FilledButton(
              onPressed: () => Navigator.of(ctx).pop(true),
              child: const Text('Take the risk'),
            ),
          ],
        ),
      );
      if (confirmed != true) return;
    }
    if (!context.mounted) return;
    await context.read<SessionProvider>().submitPresetChoice(choice);
  }

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final children = <Widget>[Text(choice.text)];
    if (_showIcon) {
      children.insert(
        0,
        Padding(
          padding: const EdgeInsets.only(right: 6),
          child: Icon(
            Icons.warning_amber,
            size: 16,
            color: theme.colorScheme.error,
          ),
        ),
      );
    }
    return ElevatedButton(
      onPressed: disabled ? null : () => _onTap(context),
      child: Row(mainAxisSize: MainAxisSize.min, children: children),
    );
  }
}
