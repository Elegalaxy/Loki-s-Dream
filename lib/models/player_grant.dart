/// A concrete power / trait / ability that the protagonist starts the run
/// with. Unlike [PowerSystem] (which describes how powers exist in the
/// WORLD), a [PlayerGrant] declares what the PLAYER specifically possesses.
///
/// Grants live in two places:
///   1. On the world side: `WorldDraft.playerGrants` + `WorldVersion.playerGrants`.
///   2. On the session side: copied into `PlayerState.traits` at run-start so
///      every turn's prompt carries them as canon character state.
///
/// The optional [linkedPowerSystem] is a free-text reference (we use the
/// linked Power System's `name`) so renames/reorders don't break the link.
class PlayerGrant {
  /// Short display name (e.g. "Spirit Fox bond", "System overlay",
  /// "Cinder hands"). Required, free text.
  final String name;

  /// Optional name of a [PowerSystem] declared in the same world. Empty when
  /// the grant is mundane (e.g. "Olympic-grade swimmer") or stands alone.
  final String linkedPowerSystem;

  /// Concrete, present-tense description of what the player can do
  /// (e.g. "You can summon a bound fox at will."). This is the part the
  /// Story Engine reads on every turn.
  final String description;

  /// Optional power-tier / proficiency label ("novice", "level 1",
  /// "untrained", "master"). Free text — kept loose on purpose.
  final String tier;

  /// Optional cost/cooldown/restriction the LLM must honor
  /// (e.g. "Once per scene; costs 10 HP.").
  final String limits;

  const PlayerGrant({
    required this.name,
    this.linkedPowerSystem = '',
    required this.description,
    this.tier = '',
    this.limits = '',
  });

  factory PlayerGrant.empty() => const PlayerGrant(
        name: '',
        linkedPowerSystem: '',
        description: '',
        tier: '',
        limits: '',
      );

  factory PlayerGrant.fromMap(Map<String, dynamic> map) {
    return PlayerGrant(
      name: (map['name'] as String?) ?? '',
      linkedPowerSystem: (map['linkedPowerSystem'] as String?) ?? '',
      description: (map['description'] as String?) ?? '',
      tier: (map['tier'] as String?) ?? '',
      limits: (map['limits'] as String?) ?? '',
    );
  }

  Map<String, dynamic> toMap() => {
        'name': name,
        'linkedPowerSystem': linkedPowerSystem,
        'description': description,
        'tier': tier,
        'limits': limits,
      };

  PlayerGrant copyWith({
    String? name,
    String? linkedPowerSystem,
    String? description,
    String? tier,
    String? limits,
  }) {
    return PlayerGrant(
      name: name ?? this.name,
      linkedPowerSystem: linkedPowerSystem ?? this.linkedPowerSystem,
      description: description ?? this.description,
      tier: tier ?? this.tier,
      limits: limits ?? this.limits,
    );
  }

  /// One-line summary used inside the Story Engine `settingDigest` block and
  /// in the opening scene narrative. Example:
  /// `"Spirit Fox bond (Nen, novice): you can summon a bound fox at will. Limit: once per scene."`
  String summaryLine() {
    final n = name.trim().isEmpty ? '(unnamed)' : name.trim();
    final tags = <String>[];
    if (linkedPowerSystem.trim().isNotEmpty) tags.add(linkedPowerSystem.trim());
    if (tier.trim().isNotEmpty) tags.add(tier.trim());
    final head = tags.isEmpty ? n : '$n (${tags.join(', ')})';
    final body =
        description.trim().isEmpty ? '' : ': ${description.trim()}';
    final limit =
        limits.trim().isEmpty ? '' : ' Limit: ${limits.trim()}';
    return '$head$body$limit';
  }
}
