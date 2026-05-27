/// One trait's worth of "what this power is doing right now" output emitted
/// by the Story Engine each turn.
///
/// The schema is intentionally loose: each entry attaches lines to a trait
/// the player owns (`traitName`), so the UI can group / icon / explain per
/// trait. Lines are free-form — the LLM picks the style that fits the
/// trait's nature (terse numbers for mechanical traits, present-tense prose
/// for perceptual ones, blunt status for stances, etc.).
///
/// When no trait has anything concrete to surface in a given turn the
/// entire `power_manifest` array is empty and the UI renders nothing.
class PowerManifestEntry {
  /// Free-text name the model uses to identify which player trait this entry
  /// belongs to. Matched (case-insensitive) against the active
  /// `PlayerState.traits[].name` for the popover that explains the trait.
  /// Unknown names still render — they just can't show the explainer.
  final String traitName;

  /// Optional `PowerSystem.name` the trait is linked to (e.g. "System",
  /// "Pyromancy"). Used by the UI to pick an icon. Empty for mundane grants.
  final String linkedPowerSystem;

  /// 1-4 short blurbs (≤ ~12 words each) describing what the trait
  /// shows / does / costs / observes this turn. Empty entries are dropped
  /// by the parser.
  final List<String> lines;

  const PowerManifestEntry({
    required this.traitName,
    this.linkedPowerSystem = '',
    required this.lines,
  });

  factory PowerManifestEntry.fromMap(Map<String, dynamic> map) {
    final rawLines = (map['lines'] as List?) ?? const [];
    return PowerManifestEntry(
      traitName: (map['trait_name'] as String?) ?? '',
      linkedPowerSystem: (map['linked_power_system'] as String?) ?? '',
      lines: rawLines
          .whereType<String>()
          .map((s) => s.trim())
          .where((s) => s.isNotEmpty)
          .toList(),
    );
  }

  Map<String, dynamic> toMap() => {
        'trait_name': traitName,
        'linked_power_system': linkedPowerSystem,
        'lines': lines,
      };
}
