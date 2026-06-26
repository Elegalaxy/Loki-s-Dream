import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../models/game_options.dart';
import '../models/session.dart';
import '../providers/session_provider.dart';
import '../services/json_repair.dart';
import '../widgets/game_over_overlay.dart';
import '../widgets/interaction_zone.dart';
import '../widgets/model_indicator.dart';
import '../widgets/rewind_overlay.dart';
import '../widgets/scene_view.dart';
import 'settings_screen.dart';

class GameScreen extends StatefulWidget {
  const GameScreen({super.key, required this.saveId});

  /// Save slot this screen plays. Must already exist under
  /// `sessions/{uid}/saves/{saveId}` — callers (HomeShell.Resume,
  /// WorldDetail.TryThisWorld, GameOverOverlay.StartNewGame) handle creation.
  final String saveId;

  @override
  State<GameScreen> createState() => _GameScreenState();
}

class _GameScreenState extends State<GameScreen> {
  int? _lastShownDamageTurn;

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (!mounted) return;
      debugPrint('[GameScreen] initState openSave=${widget.saveId}');
      context.read<SessionProvider>().openSave(widget.saveId);
    });
  }

  @override
  void dispose() {
    // Release the active-save subscription so the next save can take over.
    // Best-effort: provider may already be torn down on sign-out.
    debugPrint('[GameScreen] dispose closeSave=${widget.saveId}');
    try {
      // We deliberately do not use context.read here because the widget tree
      // is being unmounted; provider lookup may fail. Resolved upstream.
      // ignore: use_build_context_synchronously
      Provider.of<SessionProvider>(context, listen: false).closeSave();
    } catch (_) {}
    super.dispose();
  }

  void _maybeShowDamageToast(BuildContext context, Session session) {
    final delta = session.currentScene.lastDamageDelta;
    if (delta == 0) return;
    if (_lastShownDamageTurn == session.currentTurn) return;
    _lastShownDamageTurn = session.currentTurn;

    final isDamage = delta > 0;
    final label = isDamage ? '-$delta HP' : '+${-delta} HP';
    final color = isDamage ? Colors.redAccent : Colors.greenAccent.shade400;
    final messenger = ScaffoldMessenger.of(context);
    messenger.clearSnackBars();
    messenger.showSnackBar(
      SnackBar(
        backgroundColor: color.withValues(alpha: 0.95),
        content: Text(
          label,
          style: const TextStyle(
            color: Colors.black,
            fontWeight: FontWeight.bold,
          ),
        ),
        duration: const Duration(milliseconds: 1600),
        behavior: SnackBarBehavior.floating,
      ),
    );
  }

  void _maybeShowTransient(BuildContext context, SessionProvider provider) {
    final msg = provider.transientMessage;
    if (msg == null) return;
    final messenger = ScaffoldMessenger.of(context);
    messenger.clearSnackBars();
    messenger.showSnackBar(
      SnackBar(
        content: Text(msg),
        duration: const Duration(seconds: 4),
        behavior: SnackBarBehavior.floating,
      ),
    );
    provider.clearTransientMessage();
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(
        leading: Navigator.of(context).canPop()
            ? IconButton(
                icon: const Icon(Icons.arrow_back),
                tooltip: 'Home',
                onPressed: () => Navigator.of(context).pop(),
              )
            : null,
        title: const Text("Loki's Dream"),
        actions: [
          const Center(child: ModelIndicator()),
          IconButton(
            icon: const Icon(Icons.tune),
            tooltip: 'Run options',
            onPressed: () {
              debugPrint('[GameScreen] open Run options sheet');
              _showRunOptionsSheet(context);
            },
          ),
          IconButton(
            icon: const Icon(Icons.settings),
            tooltip: 'Settings',
            onPressed: () {
              Navigator.of(context).push(
                MaterialPageRoute(builder: (_) => const SettingsScreen()),
              );
            },
          ),
        ],
      ),
      body: Consumer<SessionProvider>(
        builder: (context, provider, _) {
          // Guard for the transient window between openSave() being called
          // and the first Firestore snapshot landing. Without this, the UI
          // briefly renders the previously-active save's scene.
          final isOurSave = provider.activeSaveId == widget.saveId;
          if (!provider.bootstrapped ||
              !isOurSave ||
              provider.session == null) {
            return const Center(child: CircularProgressIndicator());
          }
          final session = provider.session!;
          WidgetsBinding.instance.addPostFrameCallback((_) {
            if (!mounted) return;
            _maybeShowDamageToast(context, session);
            _maybeShowTransient(context, provider);
          });

          final body = Column(
            children: [
              Expanded(child: SceneView(session: session)),
              if (provider.lastError != null)
                _ErrorBanner(message: provider.lastError!),
              InteractionZone(session: session),
            ],
          );

          if (session.status == SessionStatus.gameOver) {
            return Stack(
              children: [
                IgnorePointer(child: body),
                GameOverOverlay(session: session),
              ],
            );
          }
          if (provider.rewindTransition != null) {
            return Stack(
              children: [
                IgnorePointer(child: body),
                RewindOverlay(
                  message: provider.rewindTransition!,
                  onComplete: provider.clearRewindTransition,
                ),
              ],
            );
          }
          return body;
        },
      ),
    );
  }
}

/// Opens the "Run options" modal sheet (Difficulty + locked-for-this-run
/// summary). Only meaningful while a session is active; if the session
/// disappears mid-sheet (sign-out / save delete) the sheet closes itself.
void _showRunOptionsSheet(BuildContext context) {
  showModalBottomSheet<void>(
    context: context,
    isScrollControlled: true,
    showDragHandle: true,
    builder: (sheetCtx) => const _RunOptionsSheet(),
  );
}

/// Per-run controls that previously lived in Settings (PRD §11). Difficulty
/// is changeable mid-run; Death Model and Lethal Warning are locked at game
/// start (shown read-only here so the player remembers what they picked).
class _RunOptionsSheet extends StatelessWidget {
  const _RunOptionsSheet();

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    return SafeArea(
      child: Consumer<SessionProvider>(
        builder: (context, provider, _) {
          final session = provider.session;
          if (session == null) {
            // Save unloaded under us — close gracefully.
            WidgetsBinding.instance.addPostFrameCallback((_) {
              if (Navigator.of(context).canPop()) Navigator.of(context).pop();
            });
            return const SizedBox(
              height: 120,
              child: Center(child: CircularProgressIndicator()),
            );
          }
          final isProcessing =
              session.status == SessionStatus.processingAction;
          return Padding(
            padding: const EdgeInsets.fromLTRB(16, 4, 16, 24),
            child: Column(
              mainAxisSize: MainAxisSize.min,
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                Text(
                  'Run options',
                  style: theme.textTheme.titleLarge,
                ),
                const SizedBox(height: 4),
                Text(
                  'Settings that belong to this save slot only.',
                  style: theme.textTheme.bodySmall,
                ),
                const SizedBox(height: 16),
                Text(
                  'Difficulty',
                  style: theme.textTheme.titleMedium,
                ),
                const SizedBox(height: 4),
                Text(
                  'How harsh the world is. Changeable any time; takes effect from your next turn.',
                  style: theme.textTheme.bodySmall,
                ),
                const SizedBox(height: 12),
                _DifficultyRow(
                  current: session.gameOptions.difficulty,
                  disabled: isProcessing,
                  onSelect: (d) {
                    debugPrint('[RunOptions] difficulty tap -> ${d.name}');
                    provider.updateDifficulty(d);
                  },
                ),
                const Divider(height: 32),
                Text(
                  'Locked for this run',
                  style: theme.textTheme.titleMedium,
                ),
                const SizedBox(height: 8),
                _RunLockedRow(
                  label: 'Death Model',
                  value: _capitalize(session.gameOptions.deathModel.name),
                ),
                _RunLockedRow(
                  label: 'Lethal Warning',
                  value: _capitalize(session.gameOptions.lethalWarning.name),
                ),
                const SizedBox(height: 4),
                Text(
                  'Use "New Game" (Home) to change locked options for the next run.',
                  style: theme.textTheme.bodySmall,
                ),
              ],
            ),
          );
        },
      ),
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

class _RunLockedRow extends StatelessWidget {
  const _RunLockedRow({required this.label, required this.value});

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

/// Banner shown above [InteractionZone] when `SessionProvider.lastError`
/// is set. When the error message is prefixed with
/// [kLlmMalformedJsonSentinel] (raised by [StoryEngineParse] when an LLM
/// response fails JSON decoding even after a repair pass), we strip the
/// sentinel, show the message in an amber "soft warning" style, and drop
/// the noisy `Error:` prefix. Other errors keep the previous red-banner
/// look so unexpected failures still stand out.
class _ErrorBanner extends StatelessWidget {
  const _ErrorBanner({required this.message});

  final String message;

  @override
  Widget build(BuildContext context) {
    final isMalformedJson = message.startsWith(kLlmMalformedJsonSentinel);
    final text = isMalformedJson
        ? message.substring(kLlmMalformedJsonSentinel.length)
        : 'Error: $message';
    final bg = isMalformedJson
        ? Colors.amber.withValues(alpha: 0.12)
        : Colors.red.withValues(alpha: 0.1);
    final fg = isMalformedJson ? Colors.amberAccent : Colors.redAccent;
    return Container(
      width: double.infinity,
      padding: const EdgeInsets.all(8),
      color: bg,
      child: Text(text, style: TextStyle(color: fg)),
    );
  }
}
