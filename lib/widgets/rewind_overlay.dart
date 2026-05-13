import 'dart:async';

import 'package:flutter/material.dart';

/// One-shot overlay shown during a rewind death (PRD §12.2 narrative beat).
/// Fades in, holds for a moment, then fires [onComplete] so the parent can
/// dismiss it.
class RewindOverlay extends StatefulWidget {
  const RewindOverlay({
    super.key,
    required this.message,
    required this.onComplete,
    this.duration = const Duration(milliseconds: 2200),
  });

  final String message;
  final VoidCallback onComplete;
  final Duration duration;

  @override
  State<RewindOverlay> createState() => _RewindOverlayState();
}

class _RewindOverlayState extends State<RewindOverlay>
    with SingleTickerProviderStateMixin {
  late final AnimationController _controller;
  late final Animation<double> _opacity;
  Timer? _holdTimer;

  @override
  void initState() {
    super.initState();
    _controller = AnimationController(
      vsync: this,
      duration: const Duration(milliseconds: 360),
    );
    _opacity = CurvedAnimation(parent: _controller, curve: Curves.easeOut);
    _controller.forward();
    _holdTimer = Timer(widget.duration, () async {
      if (!mounted) return;
      await _controller.reverse();
      if (mounted) widget.onComplete();
    });
  }

  @override
  void dispose() {
    _holdTimer?.cancel();
    _controller.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    return FadeTransition(
      opacity: _opacity,
      child: Container(
        color: Colors.black.withValues(alpha: 0.85),
        alignment: Alignment.center,
        padding: const EdgeInsets.all(32),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            Icon(
              Icons.history_toggle_off,
              size: 56,
              color: theme.colorScheme.tertiary,
            ),
            const SizedBox(height: 20),
            Text(
              'REWINDING',
              style: theme.textTheme.titleLarge?.copyWith(
                color: theme.colorScheme.tertiary,
                letterSpacing: 4,
                fontWeight: FontWeight.bold,
              ),
            ),
            const SizedBox(height: 16),
            ConstrainedBox(
              constraints: const BoxConstraints(maxWidth: 480),
              child: Text(
                widget.message,
                textAlign: TextAlign.center,
                style: theme.textTheme.bodyMedium?.copyWith(
                  color: Colors.white70,
                  fontStyle: FontStyle.italic,
                ),
              ),
            ),
          ],
        ),
      ),
    );
  }
}
