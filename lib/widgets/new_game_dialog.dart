import 'package:flutter/material.dart';

import '../models/game_options.dart';
import '../models/session.dart' show VersionMode;

/// Bundle returned by [NewGameDialog]: the chosen [GameOptions] plus the
/// `versionMode` for the new save (latest vs pinned-to-current-version).
class NewGameSelection {
  final GameOptions options;
  final VersionMode versionMode;

  const NewGameSelection({
    required this.options,
    required this.versionMode,
  });
}

/// Dialog shown before starting a new game. Captures difficulty, deathModel,
/// lethalWarning, and (when a world version is supplied) the save's
/// versionMode. Death model + lethal warning are locked for the run.
///
/// [warningText] (optional) renders as an inline caution banner at the top —
/// used by "Try this world" to surface any pre-flight notice without a
/// separate confirm dialog.
class NewGameDialog extends StatefulWidget {
  const NewGameDialog({
    super.key,
    this.initial,
    this.warningText,
    this.currentVersionId,
    this.initialVersionMode = VersionMode.latest,
  });

  /// If provided, pre-fills the dialog. Defaults to [GameOptions.defaults].
  final GameOptions? initial;

  /// Optional caution banner shown above the pickers.
  final String? warningText;

  /// World version this save will start on. When non-null the dialog renders
  /// the version-mode picker (Latest vs Pin); when null the dialog hides it
  /// and defaults to `latest`.
  final String? currentVersionId;

  /// Pre-selected version mode (effective only when [currentVersionId] is
  /// supplied). Defaults to `latest` per PRD §9 / Stage 6.
  final VersionMode initialVersionMode;

  /// Convenience helper: returns the chosen [NewGameSelection], or null on
  /// cancel.
  static Future<NewGameSelection?> show(
    BuildContext context, {
    GameOptions? initial,
    String? warningText,
    String? currentVersionId,
    VersionMode initialVersionMode = VersionMode.latest,
  }) {
    return showDialog<NewGameSelection>(
      context: context,
      builder: (_) => NewGameDialog(
        initial: initial,
        warningText: warningText,
        currentVersionId: currentVersionId,
        initialVersionMode: initialVersionMode,
      ),
    );
  }

  @override
  State<NewGameDialog> createState() => _NewGameDialogState();
}

class _NewGameDialogState extends State<NewGameDialog> {
  late Difficulty _difficulty;
  late DeathModel _deathModel;
  late LethalWarning _lethalWarning;
  late VersionMode _versionMode;

  @override
  void initState() {
    super.initState();
    final init = widget.initial ?? GameOptions.defaults();
    _difficulty = init.difficulty;
    _deathModel = init.deathModel;
    _lethalWarning = init.lethalWarning;
    _versionMode = widget.initialVersionMode;
  }

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final showVersionMode = widget.currentVersionId != null;
    return AlertDialog(
      title: const Text('Start New Game'),
      content: SizedBox(
        width: 420,
        child: SingleChildScrollView(
          child: Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              if (widget.warningText != null) ...[
                Container(
                  padding: const EdgeInsets.all(10),
                  decoration: BoxDecoration(
                    color: theme.colorScheme.errorContainer.withValues(alpha: 0.35),
                    borderRadius: BorderRadius.circular(8),
                    border: Border.all(
                      color: theme.colorScheme.error.withValues(alpha: 0.5),
                    ),
                  ),
                  child: Row(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Icon(
                        Icons.warning_amber_outlined,
                        size: 18,
                        color: theme.colorScheme.error,
                      ),
                      const SizedBox(width: 8),
                      Expanded(
                        child: Text(
                          widget.warningText!,
                          style: theme.textTheme.bodySmall,
                        ),
                      ),
                    ],
                  ),
                ),
                const SizedBox(height: 16),
              ],
              if (showVersionMode) ...[
                Text(
                  'World version (locked for this run)',
                  style: theme.textTheme.titleSmall,
                ),
                const SizedBox(height: 4),
                _VersionModePicker(
                  value: _versionMode,
                  pinnedVersionId: widget.currentVersionId!,
                  onChanged: (v) => setState(() => _versionMode = v),
                ),
                const SizedBox(height: 20),
              ],
              Text(
                'Difficulty (changeable any time)',
                style: theme.textTheme.titleSmall,
              ),
              const SizedBox(height: 4),
              _DifficultyPicker(
                value: _difficulty,
                onChanged: (v) => setState(() => _difficulty = v),
              ),
              const SizedBox(height: 20),
              Text(
                'Death Model (locked for this run)',
                style: theme.textTheme.titleSmall,
              ),
              const SizedBox(height: 4),
              _DeathModelPicker(
                value: _deathModel,
                onChanged: (v) => setState(() => _deathModel = v),
              ),
              const SizedBox(height: 20),
              Text(
                'Lethal Warning (locked for this run)',
                style: theme.textTheme.titleSmall,
              ),
              const SizedBox(height: 4),
              _LethalWarningPicker(
                value: _lethalWarning,
                onChanged: (v) => setState(() => _lethalWarning = v),
              ),
            ],
          ),
        ),
      ),
      actions: [
        TextButton(
          onPressed: () => Navigator.of(context).pop(),
          child: const Text('Cancel'),
        ),
        FilledButton(
          onPressed: () => Navigator.of(context).pop(
            NewGameSelection(
              options: GameOptions(
                difficulty: _difficulty,
                deathModel: _deathModel,
                lethalWarning: _lethalWarning,
              ),
              versionMode: _versionMode,
            ),
          ),
          child: const Text('Begin'),
        ),
      ],
    );
  }
}

class _VersionModePicker extends StatelessWidget {
  const _VersionModePicker({
    required this.value,
    required this.pinnedVersionId,
    required this.onChanged,
  });

  final VersionMode value;
  final String pinnedVersionId;
  final ValueChanged<VersionMode> onChanged;

  static const Map<VersionMode, String> _labels = {
    VersionMode.latest: 'Always latest',
    VersionMode.pinned: 'Pin to current version',
  };

  String _descriptionFor(VersionMode m) {
    switch (m) {
      case VersionMode.latest:
        return 'Each turn uses the world\'s newest published version. New '
            'lore from the author flows in mid-run.';
      case VersionMode.pinned:
        return 'Locks the save to this version ($pinnedVersionId). Future '
            'edits the author publishes will not affect this run.';
    }
  }

  @override
  Widget build(BuildContext context) {
    return Column(
      children: [
        for (final m in VersionMode.values)
          _RadioRow(
            label: _labels[m] ?? m.name,
            description: _descriptionFor(m),
            selected: m == value,
            onTap: () => onChanged(m),
          ),
      ],
    );
  }
}

class _DifficultyPicker extends StatelessWidget {
  const _DifficultyPicker({required this.value, required this.onChanged});

  final Difficulty value;
  final ValueChanged<Difficulty> onChanged;

  static const Map<Difficulty, String> _descriptions = {
    Difficulty.easy: 'Small mistakes lose 1-5 HP; lethal outcomes are rare.',
    Difficulty.standard: 'Small mistakes lose 5-15 HP; big mistakes can be lethal.',
    Difficulty.harsh: 'Mid mistakes lose 20-40 HP; lethal traps are common.',
    Difficulty.brutal: 'One wrong move can kill outright; survival feels earned.',
  };

  @override
  Widget build(BuildContext context) {
    return Column(
      children: [
        for (final d in Difficulty.values)
          _RadioRow(
            label: _capitalize(d.name),
            description: _descriptions[d] ?? '',
            selected: d == value,
            onTap: () => onChanged(d),
          ),
      ],
    );
  }
}

class _DeathModelPicker extends StatelessWidget {
  const _DeathModelPicker({required this.value, required this.onChanged});

  final DeathModel value;
  final ValueChanged<DeathModel> onChanged;

  static const Map<DeathModel, String> _descriptions = {
    DeathModel.permadeath:
        'Death is final. Only option is starting a new game.',
    DeathModel.rewind:
        'On death, undo the fatal action and resume from the prior decision.',
    DeathModel.resurrection:
        'On death, story explains your return. HP=50, half inventory lost, scarred for 5 turns.',
  };

  @override
  Widget build(BuildContext context) {
    return Column(
      children: [
        for (final m in DeathModel.values)
          _RadioRow(
            label: _capitalize(m.name),
            description: _descriptions[m] ?? '',
            selected: m == value,
            onTap: () => onChanged(m),
          ),
      ],
    );
  }
}

class _LethalWarningPicker extends StatelessWidget {
  const _LethalWarningPicker({required this.value, required this.onChanged});

  final LethalWarning value;
  final ValueChanged<LethalWarning> onChanged;

  static const Map<LethalWarning, String> _descriptions = {
    LethalWarning.none: 'No indication. Blind risk.',
    LethalWarning.subtle:
        'Lethal choices show a small warning icon. Tap proceeds without confirmation.',
    LethalWarning.explicit:
        'Lethal choices show an icon AND require confirmation before being taken.',
  };

  @override
  Widget build(BuildContext context) {
    return Column(
      children: [
        for (final w in LethalWarning.values)
          _RadioRow(
            label: _capitalize(w.name),
            description: _descriptions[w] ?? '',
            selected: w == value,
            onTap: () => onChanged(w),
          ),
      ],
    );
  }
}

class _RadioRow extends StatelessWidget {
  const _RadioRow({
    required this.label,
    required this.description,
    required this.selected,
    required this.onTap,
  });

  final String label;
  final String description;
  final bool selected;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    return InkWell(
      onTap: onTap,
      borderRadius: BorderRadius.circular(8),
      child: Padding(
        padding: const EdgeInsets.symmetric(vertical: 6, horizontal: 4),
        child: Row(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Icon(
              selected
                  ? Icons.radio_button_checked
                  : Icons.radio_button_unchecked,
              color: selected ? theme.colorScheme.primary : null,
              size: 20,
            ),
            const SizedBox(width: 10),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(label, style: theme.textTheme.bodyMedium),
                  Text(description, style: theme.textTheme.bodySmall),
                ],
              ),
            ),
          ],
        ),
      ),
    );
  }
}

String _capitalize(String s) =>
    s.isEmpty ? s : s[0].toUpperCase() + s.substring(1);
