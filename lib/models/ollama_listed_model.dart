/// One entry from Ollama `GET /api/tags`.
class OllamaListedModel {
  final String name;
  /// On-disk size in bytes when Ollama reports it.
  final int? sizeBytes;

  const OllamaListedModel({required this.name, this.sizeBytes});

  /// Human-readable disk size for UI (e.g. `4.2 GB`).
  String get sizeLabel {
    final b = sizeBytes;
    if (b == null || b <= 0) return '—';
    if (b < 1024) return '$b B';
    if (b < 1024 * 1024) return '${(b / 1024).toStringAsFixed(1)} KB';
    if (b < 1024 * 1024 * 1024) {
      return '${(b / (1024 * 1024)).toStringAsFixed(1)} MB';
    }
    return '${(b / (1024 * 1024 * 1024)).toStringAsFixed(1)} GB';
  }
}
