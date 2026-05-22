import 'package:flutter/foundation.dart';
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
  bool get _isCatastrophic => _isLethal && choice.isCatastrophic;
  bool get _showIcon =>
      _isLethal && lethalWarning != LethalWarning.none;
  bool get _needsConfirmation =>
      _isLethal && lethalWarning == LethalWarning.explicit;

  Future<void> _onTap(BuildContext context) async {
    if (_needsConfirmation) {
      debugPrint(
        '[InteractionZone] confirm dialog: '
        'catastrophic=$_isCatastrophic text="${choice.text}"',
      );
      final dialogTitle =
          _isCatastrophic ? 'This is suicide' : 'This may kill you';
      final dialogBody = _isCatastrophic
          ? '"${choice.text}" reads as a near-certain death. The narrator '
              'is not bluffing. If you somehow survive, the payoff would be '
              'legendary.\n\nProceed anyway?'
          : '"${choice.text}" is judged as a likely lethal action. Proceed?';
      final confirmButton =
          _isCatastrophic ? 'Embrace oblivion' : 'Take the risk';
      final confirmed = await showDialog<bool>(
        context: context,
        builder: (ctx) => AlertDialog(
          icon: Icon(
            _isCatastrophic ? Icons.dangerous : Icons.warning_amber,
            size: 36,
            color: _isCatastrophic ? Colors.red.shade900 : Colors.redAccent,
          ),
          title: Text(dialogTitle),
          content: Text(dialogBody),
          actions: [
            TextButton(
              onPressed: () => Navigator.of(ctx).pop(false),
              child: const Text('Reconsider'),
            ),
            FilledButton(
              onPressed: () => Navigator.of(ctx).pop(true),
              child: Text(confirmButton),
            ),
          ],
        ),
      );
      if (confirmed != true) return;
    } else {
      debugPrint(
        '[InteractionZone] no confirm: lethal=$_isLethal '
        'catastrophic=$_isCatastrophic warning=${lethalWarning.name} '
        'text="${choice.text}"',
      );
    }
    if (!context.mounted) return;
    await context.read<SessionProvider>().submitPresetChoice(choice);
  }

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final children = <Widget>[Text(_capFirst(choice.text))];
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

/// Safety-cap helper: upper-cases the first character if it's a lowercase
/// letter. Used to keep LLM-authored choice text reading like a sentence
/// even when the model occasionally returns lowercase.
String _capFirst(String s) {
  if (s.isEmpty) return s;
  final first = s[0];
  final upper = first.toUpperCase();
  if (first == upper) return s;
  return upper + s.substring(1);
}
