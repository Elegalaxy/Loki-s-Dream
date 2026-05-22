/// A single "system of power" inside a world: classical magic, a LitRPG-style
/// System overlay, cultivation, nen, stands, psionics, magitech, eldritch
/// pacts, mutations, etc. A world may declare 0..N of these; an empty list
/// means a fully mundane setting.
///
/// Stored inside [WorldDraft] (as part of `draft.powerSystems`) and inside
/// each immutable [WorldVersion] (as `powerSystems`). The legacy single
/// `magicSystem: String` field is no longer used anywhere.
///
/// Schema note (2026-05): the previously-separate `costs` field has been
/// folded into [rules] (a single freeform "Rules & costs" block). Reads
/// from older docs that still have a top-level `costs` string transparently
/// fold it into [rules] so the engine and UI never see the legacy shape.
class PowerSystem {
  /// Display name as the player will see it (e.g. "The System", "Nen",
  /// "House Magic"). Free text.
  final String name;

  /// Template key from `power_system_templates.dart` — purely a UI affordance
  /// for autofilling [rules] when the author picks one. Round-tripped so we
  /// can re-style the card.
  final String template;

  /// `unknown | hidden | rare | uncommon | common | ubiquitous`. Free string
  /// (we don't make this an enum so future authors can use their own labels).
  final String prevalence;

  /// How users acquire it: any of
  /// `innate, learned, granted, contractual, technological, divine, parasitic,
  /// random`. Multi-select. Plain strings to keep Firestore mapping trivial.
  final List<String> sources;

  /// The canon rules paragraph the Story Engine must respect, including any
  /// costs / limits / drawbacks. This is the most important field —
  /// everything else just decorates it.
  final String rules;

  const PowerSystem({
    required this.name,
    required this.template,
    required this.prevalence,
    required this.sources,
    required this.rules,
  });

  factory PowerSystem.empty() => const PowerSystem(
        name: '',
        template: 'custom',
        prevalence: 'rare',
        sources: <String>[],
        rules: '',
      );

  factory PowerSystem.fromMap(Map<String, dynamic> map) {
    final rawRules = (map['rules'] as String?) ?? '';
    final legacyCosts = (map['costs'] as String?) ?? '';
    return PowerSystem(
      name: (map['name'] as String?) ?? '',
      template: (map['template'] as String?) ?? 'custom',
      prevalence: (map['prevalence'] as String?) ?? 'rare',
      sources: (map['sources'] as List?)?.cast<String>() ?? const <String>[],
      rules: _foldLegacyCosts(rules: rawRules, costs: legacyCosts),
    );
  }

  /// Read-time compat: prepend old `Costs: ...` text into rules if it isn't
  /// already there. Idempotent (safe to call repeatedly on already-merged
  /// data). The migration button in Settings rewrites the doc in the new
  /// shape so this fallback only matters during the transition window.
  static String _foldLegacyCosts({required String rules, required String costs}) {
    final c = costs.trim();
    if (c.isEmpty) return rules;
    final marker = 'Costs: $c';
    if (rules.contains(marker)) return rules;
    if (rules.trim().isEmpty) return marker;
    return '$marker\n\n${rules.trim()}';
  }

  Map<String, dynamic> toMap() => {
        'name': name,
        'template': template,
        'prevalence': prevalence,
        'sources': sources,
        'rules': rules,
      };

  PowerSystem copyWith({
    String? name,
    String? template,
    String? prevalence,
    List<String>? sources,
    String? rules,
  }) {
    return PowerSystem(
      name: name ?? this.name,
      template: template ?? this.template,
      prevalence: prevalence ?? this.prevalence,
      sources: sources ?? this.sources,
      rules: rules ?? this.rules,
    );
  }

  /// Compact one-line summary used inside `WorldRef.settingDigest` / prompts.
  /// Example: `"The System (system, ubiquitous, granted): Players see status windows..."`
  String summaryLine() {
    final n = name.trim().isEmpty ? '(unnamed)' : name.trim();
    final parts = <String>[template];
    if (prevalence.isNotEmpty) parts.add(prevalence);
    if (sources.isNotEmpty) parts.add(sources.join('+'));
    final head = '$n (${parts.join(', ')})';
    final body = rules.trim().isEmpty ? '' : ': ${rules.trim()}';
    return '$head$body';
  }
}
