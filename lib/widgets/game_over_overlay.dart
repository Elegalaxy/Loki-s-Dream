import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../models/session.dart';
import '../models/world.dart';
import '../providers/session_provider.dart';
import '../screens/home_shell.dart';
import '../services/world_service.dart';
import 'new_game_dialog.dart';

/// Full-screen overlay shown when `session.status == SessionStatus.gameOver`.
/// Currently used only for the permadeath death model.
class GameOverOverlay extends StatelessWidget {
  const GameOverOverlay({super.key, required this.session});

  final Session session;

  Future<void> _onStartNewGame(BuildContext context) async {
    final worldRef = session.worldRef;
    final provider = context.read<SessionProvider>();
    final messenger = ScaffoldMessenger.of(context);
    final nav = Navigator.of(context);

    if (worldRef == null) {
      // Defensive fallback: a session that died without a world ref. Today
      // this shouldn't happen because dying requires a world-launched run,
      // but if it does, keep the legacy "fresh defaults" path so the player
      // isn't stuck.
      debugPrint('[GameOverOverlay] No worldRef on session; legacy fallback.');
      final options = await NewGameDialog.show(
        context,
        initial: session.gameOptions,
      );
      if (options != null && context.mounted) {
        await provider.startNewGame(options);
      }
      return;
    }

    debugPrint(
      '[GameOverOverlay] Resolving world ${worldRef.worldId}/${worldRef.versionId}',
    );
    final worlds = context.read<WorldService>();
    World? world;
    WorldVersion? version;
    try {
      world = await worlds.getWorld(worldRef.worldId);
      version = world == null
          ? null
          : await worlds.getVersion(worldRef.worldId, worldRef.versionId);
    } catch (e) {
      debugPrint('[GameOverOverlay] world fetch failed: $e');
    }

    if (!context.mounted) return;

    if (world == null || version == null) {
      debugPrint(
        '[GameOverOverlay] world/version missing -> navigate Home → Library tab',
      );
      messenger.showSnackBar(
        const SnackBar(
          content: Text(
            'The original world is no longer available. Pick a new world.',
          ),
        ),
      );
      homeTabIndex.value = 1;
      nav.popUntil((r) => r.isFirst);
      return;
    }

    final options = await NewGameDialog.show(
      context,
      initial: session.gameOptions,
    );
    if (options == null || !context.mounted) return;

    debugPrint(
      '[GameOverOverlay] startNewGameFromWorld world=${world.id} options=${options.toMap()}',
    );
    await provider.startNewGameFromWorld(
      world: world,
      version: version,
      options: options,
    );
  }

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
            onPressed: () => _onStartNewGame(context),
          ),
        ],
      ),
    );
  }
}
