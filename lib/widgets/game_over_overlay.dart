import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../models/session.dart';
import '../providers/session_provider.dart';
import 'new_game_dialog.dart';

/// Full-screen overlay shown when `session.status == SessionStatus.gameOver`.
/// Currently used only for the permadeath death model.
class GameOverOverlay extends StatelessWidget {
  const GameOverOverlay({super.key, required this.session});

  final Session session;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    return Container(
      color: Colors.black.withValues(alpha: 0.75),
      alignment: Alignment.center,
      padding: const EdgeInsets.all(24),
      child: Column(
        mainAxisSize: MainAxisSize.min,
        children: [
          Icon(
            Icons.dangerous_outlined,
            size: 64,
            color: theme.colorScheme.error,
          ),
          const SizedBox(height: 16),
          Text(
            'YOU DIED',
            style: theme.textTheme.displaySmall?.copyWith(
              color: theme.colorScheme.error,
              fontWeight: FontWeight.bold,
              letterSpacing: 2,
            ),
          ),
          const SizedBox(height: 16),
          ConstrainedBox(
            constraints: const BoxConstraints(maxWidth: 480),
            child: Text(
              session.currentScene.narrativeText,
              textAlign: TextAlign.center,
              style: theme.textTheme.bodyLarge?.copyWith(color: Colors.white70),
            ),
          ),
          const SizedBox(height: 24),
          FilledButton.icon(
            icon: const Icon(Icons.refresh),
            label: const Text('Start New Game'),
            onPressed: () async {
              final options = await NewGameDialog.show(
                context,
                initial: session.gameOptions,
              );
              if (options != null && context.mounted) {
                await context.read<SessionProvider>().startNewGame(options);
              }
            },
          ),
        ],
      ),
    );
  }
}
