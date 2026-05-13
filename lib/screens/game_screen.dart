import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../models/session.dart';
import '../providers/session_provider.dart';
import '../widgets/game_over_overlay.dart';
import '../widgets/interaction_zone.dart';
import '../widgets/rewind_overlay.dart';
import '../widgets/scene_view.dart';
import 'settings_screen.dart';

class GameScreen extends StatefulWidget {
  const GameScreen({super.key});

  @override
  State<GameScreen> createState() => _GameScreenState();
}

class _GameScreenState extends State<GameScreen> {
  int? _lastShownDamageTurn;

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
          if (!provider.bootstrapped || provider.session == null) {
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
                Container(
                  width: double.infinity,
                  padding: const EdgeInsets.all(8),
                  color: Colors.red.withValues(alpha: 0.1),
                  child: Text(
                    'Error: ${provider.lastError}',
                    style: const TextStyle(color: Colors.redAccent),
                  ),
                ),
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
