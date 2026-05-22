import '../models/power_system.dart';

/// A starter blueprint for a [PowerSystem]. Picking a template in the world
/// builder autofills `name`, `prevalence`, `sources` and `rules` (the author
/// can then edit any field). The `key` is the stable id stored on
/// `PowerSystem.template`.
///
/// Schema note (2026-05): the previously-separate `defaultCosts` has been
/// folded into `starterRules` as a leading "Costs: ..." paragraph.
class PowerSystemTemplate {
  final String key;
  final String displayName;
  final String tagline;
  final String defaultName;
  final String defaultPrevalence;
  final List<String> defaultSources;
  final String starterRules;

  const PowerSystemTemplate({
    required this.key,
    required this.displayName,
    required this.tagline,
    required this.defaultName,
    required this.defaultPrevalence,
    required this.defaultSources,
    required this.starterRules,
  });

  PowerSystem instantiate() => PowerSystem(
        name: defaultName,
        template: key,
        prevalence: defaultPrevalence,
        sources: List<String>.from(defaultSources),
        rules: starterRules,
      );
}

const List<String> kPowerPrevalenceOptions = <String>[
  'unknown',
  'hidden',
  'rare',
  'uncommon',
  'common',
  'ubiquitous',
];

const List<String> kPowerSourceOptions = <String>[
  'innate',
  'learned',
  'granted',
  'contractual',
  'technological',
  'divine',
  'parasitic',
  'random',
];

/// The full catalog. Order matters for the dropdown UI.
const List<PowerSystemTemplate> kPowerSystemTemplates = <PowerSystemTemplate>[
  PowerSystemTemplate(
    key: 'custom',
    displayName: 'Custom (free-form)',
    tagline: 'Write your own from scratch.',
    defaultName: '',
    defaultPrevalence: 'rare',
    defaultSources: <String>[],
    starterRules: '',
  ),
  PowerSystemTemplate(
    key: 'classical-magic',
    displayName: 'Classical magic',
    tagline: 'Spells, mana, schools (D&D, Harry Potter).',
    defaultName: 'Magic',
    defaultPrevalence: 'uncommon',
    defaultSources: <String>['learned', 'innate'],
    starterRules:
        'Costs: Mental focus, mana fatigue, components for stronger effects.\n\n'
        'A learned art with formal schools, incantations and material components. '
        'Wielders study for years; raw talent helps but is not enough. Mana fatigue '
        'limits how often big spells can be cast in a day.',
  ),
  PowerSystemTemplate(
    key: 'wild-magic',
    displayName: 'Wild / soft magic',
    tagline: 'Fairytale logic, mood-driven (Ghibli, Earthsea).',
    defaultName: 'Wild magic',
    defaultPrevalence: 'common',
    defaultSources: <String>['innate', 'random'],
    starterRules:
        'Costs: Unpredictable; the world pushes back when magic is misused.\n\n'
        'Soft and atmospheric. Magic obeys mood, story-logic and old promises '
        'more than equations. Outcomes can surprise everyone, including the user. '
        'Trying to systematise it tends to break it.',
  ),
  PowerSystemTemplate(
    key: 'divine',
    displayName: 'Divine / faith-based',
    tagline: 'Clerics, miracles, pacts with gods.',
    defaultName: 'Divine favor',
    defaultPrevalence: 'rare',
    defaultSources: <String>['granted', 'contractual'],
    starterRules:
        'Costs: The god expects service. Falling out of favor revokes the power.\n\n'
        'Power is loaned, not owned. Faithful followers may channel miracles in '
        "line with their patron's nature; heretics get nothing or worse. The "
        'deity has its own agenda and notices when it is invoked.',
  ),
  PowerSystemTemplate(
    key: 'cultivation',
    displayName: 'Cultivation / qi',
    tagline: 'Sects, breakthroughs, internal energy (xianxia / wuxia).',
    defaultName: 'Qi cultivation',
    defaultPrevalence: 'uncommon',
    defaultSources: <String>['learned', 'innate'],
    starterRules:
        'Costs: Years of training, pills, dual cultivation, dangerous breakthroughs.\n\n'
        'Practitioners refine internal energy through meditation, manuals and '
        'breakthroughs across discrete stages. Sects guard techniques jealously. '
        'A higher-stage cultivator outclasses lower stages on every axis.',
  ),
  PowerSystemTemplate(
    key: 'system',
    displayName: 'System / status window (LitRPG)',
    tagline: 'Levels, quests, notifications (Solo Leveling, Overlord).',
    defaultName: 'The System',
    defaultPrevalence: 'ubiquitous',
    defaultSources: <String>['granted', 'random'],
    starterRules:
        'Costs: Quests, levels, stat caps, EXP loss on death — set by the System.\n\n'
        'An external game-like overlay only the chosen can see: stat sheets, '
        'levels, quests, system notifications, skill unlocks. No one knows who '
        'built it. It is impersonal, ruthless, and obeyed because it works.',
  ),
  PowerSystemTemplate(
    key: 'nen-aura',
    displayName: 'Nen / aura',
    tagline: 'Aura categories with vows (HxH).',
    defaultName: 'Aura',
    defaultPrevalence: 'rare',
    defaultSources: <String>['learned', 'innate'],
    starterRules:
        'Costs: Vows: self-imposed conditions that strengthen an ability when honored.\n\n'
        'Every person has a category of aura affinity. Abilities are shaped by '
        'self-imposed vows: stricter limits make the ability stronger. Awakening '
        'aura at all requires either training or trauma.',
  ),
  PowerSystemTemplate(
    key: 'stand-spirit',
    displayName: 'Stand / bound spirit',
    tagline: 'One spirit per user (JoJo).',
    defaultName: 'Stand',
    defaultPrevalence: 'rare',
    defaultSources: <String>['innate', 'granted'],
    starterRules:
        "Costs: A Stand shares its user's wounds. Two Stands cannot coexist in one body.\n\n"
        'Each awakened user manifests exactly one bound spirit with a unique '
        'ability and personality. The spirit and user share damage. Most '
        'civilians cannot see Stands at all.',
  ),
  PowerSystemTemplate(
    key: 'quirk',
    displayName: 'Quirk / inborn power',
    tagline: 'One innate ability per person (My Hero Academia).',
    defaultName: 'Quirk',
    defaultPrevalence: 'ubiquitous',
    defaultSources: <String>['innate'],
    starterRules:
        'Costs: Overuse causes injury; some Quirks have lifelong side-effects.\n\n'
        '~80% of people are born with one Quirk: a single distinct power. '
        'Quirks are biological, often inherited, and cannot be learned. Society '
        'is structured around licensing, regulation and education of Quirks.',
  ),
  PowerSystemTemplate(
    key: 'psionic',
    displayName: 'Psionic / esper',
    tagline: 'Mind powers (Mob Psycho, Akira).',
    defaultName: 'Psionics',
    defaultPrevalence: 'rare',
    defaultSources: <String>['innate'],
    starterRules:
        'Costs: Mental strain, headaches, loss of control under emotional spikes.\n\n'
        'A small minority are born with measurable psionic talent: telekinesis, '
        'telepathy, precognition. Power scales with discipline and emotional '
        'state. Pushed too hard, the user breaks something — sometimes themselves.',
  ),
  PowerSystemTemplate(
    key: 'bender-elemental',
    displayName: 'Elemental bending',
    tagline: 'Element manipulation (Avatar).',
    defaultName: 'Bending',
    defaultPrevalence: 'common',
    defaultSources: <String>['innate', 'learned'],
    starterRules:
        'Costs: Physical forms required; benders can be incapacitated by binding them.\n\n'
        'Some people are born able to manipulate one element through martial '
        'forms. Bending requires both innate talent and decades of practice. '
        'Cultural traditions and lineage shape which styles exist.',
  ),
  PowerSystemTemplate(
    key: 'alchemy',
    displayName: 'Alchemy / equivalent exchange',
    tagline: 'Transmutation with strict costs (FMA).',
    defaultName: 'Alchemy',
    defaultPrevalence: 'uncommon',
    defaultSources: <String>['learned'],
    starterRules:
        'Costs: Equivalent exchange: nothing is created without paying its full price.\n\n'
        'A studied science of transmutation using circles, knowledge and raw '
        'materials. The law of equivalent exchange is iron: violating it has '
        'lethal or worse consequences. Most alchemy is mundane industry.',
  ),
  PowerSystemTemplate(
    key: 'magitech',
    displayName: 'Magitech / runic engineering',
    tagline: 'Magic + engineering hybrid (Arcane, Eberron).',
    defaultName: 'Magitech',
    defaultPrevalence: 'common',
    defaultSources: <String>['learned', 'technological'],
    starterRules:
        'Costs: Expensive crystals, licensed practitioners, industrial accidents.\n\n'
        'Magic has been industrialised: runes, crystals, mana batteries and '
        'enchanted machinery power society. Practitioners are licensed engineers '
        'as much as wizards. Catastrophic failure looks like an explosion plus '
        'something worse.',
  ),
  PowerSystemTemplate(
    key: 'eldritch',
    displayName: 'Eldritch / cosmic',
    tagline: 'Sanity-costing forbidden knowledge (Lovecraft).',
    defaultName: 'Forbidden lore',
    defaultPrevalence: 'hidden',
    defaultSources: <String>['contractual', 'parasitic'],
    starterRules:
        'Costs: Sanity, identity, friends, sleep. The price is paid before the user knows it.\n\n'
        'Power flows from things that should not be looked at. Each use costs '
        'something the user cannot replace. Most who succeed go mad before they '
        'become dangerous.',
  ),
  PowerSystemTemplate(
    key: 'mutation',
    displayName: 'Mutation / superhero',
    tagline: 'X-gene style innate powers.',
    defaultName: 'Mutation',
    defaultPrevalence: 'rare',
    defaultSources: <String>['innate', 'random'],
    starterRules:
        'Costs: Social fear, lab interest, occasional physical drawbacks.\n\n'
        'A minority of the population manifests distinct supernatural abilities '
        'around puberty: flight, force, mind, matter. Society is unsettled by '
        'them and oscillates between recruitment, regulation and persecution.',
  ),
  PowerSystemTemplate(
    key: 'cybernetic',
    displayName: 'Cybernetic / augmentation',
    tagline: 'Chrome, implants, augments.',
    defaultName: 'Augmentation',
    defaultPrevalence: 'common',
    defaultSources: <String>['technological'],
    starterRules:
        'Costs: Money, maintenance, immune rejection, cyber-psychosis when over-augmented.\n\n'
        'Body modification is medical industry. Quality scales with money. '
        'Over-augmentation risks personality destabilisation. Black-market clinics '
        'do what licensed ones will not.',
  ),
  PowerSystemTemplate(
    key: 'none',
    displayName: 'None / mundane',
    tagline: 'No supernatural element at all.',
    defaultName: '',
    defaultPrevalence: 'unknown',
    defaultSources: <String>[],
    starterRules: '',
  ),
];

PowerSystemTemplate? findPowerSystemTemplate(String key) {
  for (final t in kPowerSystemTemplates) {
    if (t.key == key) return t;
  }
  return null;
}
