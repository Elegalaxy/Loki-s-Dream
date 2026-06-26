import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../models/gemini_model_option.dart';
import '../models/llm_backend_prefs.dart';
import '../services/llm_prefs_store.dart';

/// Read-only chip showing the story model the user currently has selected in
/// Settings (the global [LlmPrefsStore] preference — NOT the per-save model).
///
/// Examples: "Gemini 2.5 Flash" (cloud / API) or "llama3.2" (Ollama / local).
/// Drop into an [AppBar.actions] list so the user always knows which backend
/// will generate the next turn.
class ModelIndicator extends StatelessWidget {
  const ModelIndicator({super.key});

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final llmPrefs = context.watch<LlmPrefsStore>();

    if (!llmPrefs.ready) {
      return _wrap(theme, Icons.hourglass_empty, 'Model…', 'Loading model…');
    }

    final IconData icon;
    final String label;
    final String tooltip;
    if (llmPrefs.provider == StoryLlmProvider.ollama) {
      icon = Icons.dns_outlined;
      final m = llmPrefs.ollamaModel.trim();
      label = m.isEmpty ? '(local: not set)' : m;
      tooltip = 'Local model (Ollama) — set in Settings';
    } else {
      icon = Icons.cloud_outlined;
      label = _shortGeminiName(
        GeminiModelCatalog.byIdOrDefault(llmPrefs.geminiModelId).displayName,
      );
      tooltip = 'API model (Gemini) — set in Settings';
    }

    debugPrint(
      '[ModelIndicator] provider=${llmPrefs.provider} label="$label"',
    );

    return _wrap(theme, icon, label, tooltip);
  }

  Widget _wrap(ThemeData theme, IconData icon, String label, String tooltip) {
    final color = theme.colorScheme.onSurfaceVariant;
    return Tooltip(
      message: tooltip,
      child: Padding(
        padding: const EdgeInsets.symmetric(horizontal: 12),
        child: ConstrainedBox(
          constraints: const BoxConstraints(maxWidth: 160),
          child: Row(
            mainAxisSize: MainAxisSize.min,
            children: [
              Icon(icon, size: 16, color: color),
              const SizedBox(width: 6),
              Flexible(
                child: Text(
                  label,
                  style: theme.textTheme.bodySmall?.copyWith(color: color),
                  maxLines: 1,
                  overflow: TextOverflow.ellipsis,
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }

  /// "Gemini 2.5 Flash" -> "2.5 Flash" so the chip stays compact.
  String _shortGeminiName(String displayName) {
    const prefix = 'Gemini ';
    return displayName.startsWith(prefix)
        ? displayName.substring(prefix.length)
        : displayName;
  }
}
