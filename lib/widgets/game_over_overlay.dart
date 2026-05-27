import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../models/session.dart';
import '../models/world.dart';
import '../providers/session_provider.dart';
import '../screens/game_screen.dart';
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
      // isn't stuck. Stage 6 still produces a brand-new save slot here.
      debugPrint('[GameOverOverlay] No worldRef on session; legacy fallback.');
      final selection = await NewGameDialog.show(
        context,
        initial: session.gameOptions,
      );
      if (selection == null || !context.mounted) return;
      final newSaveId = await provider.startNewLegacyGame(selection.options);
      if (newSaveId == null || !context.mounted) return;
      nav.pushReplacement(
        MaterialPageRoute<void>(builder: (_) => GameScreen(saveId: newSaveId)),
      );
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
      // For "New Game" after death we want the world's CURRENT version, not
      // whatever the dead save was pinned to — they may want fresh content.
      final vid = world?.currentVersionId ?? worldRef.versionId;
      version =
          world == null ? null : await worlds.getVersion(world.id, vid);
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

    final selection = await NewGameDialog.show(
      context,
      initial: session.gameOptions,
      currentVersionId: version.versionId,
    );
    if (selection == null || !context.mounted) return;

    debugPrint(
      '[GameOverOverlay] createSaveFromWorld world=${world.id} '
      'versionMode=${selection.versionMode.name} options=${selection.options.toMap()}',
    );
    final newSaveId = await provider.createSaveFromWorld(
      world: world,
      version: version,
      versionMode: selection.versionMode,
      options: selection.options,
    );
    if (newSaveId == null || !context.mounted) return;
    // Replace the dead GameScreen with the fresh save so back-arrow takes the
    // player straight to Home instead of through the corpse of the prior run.
    nav.pushReplacement(
      MaterialPageRoute<void>(builder: (_) => GameScreen(saveId: newSaveId)),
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
