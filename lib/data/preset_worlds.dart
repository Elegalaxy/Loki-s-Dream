import '../models/game_options.dart' show Difficulty;
import '../models/power_system.dart';
import '../models/world.dart';

/// A complete preset world (top-level + first version) before it gets written
/// to Firestore. The seeder denormalizes the seeder's handle/displayName into
/// the World record at write-time.
class PresetWorldSpec {
  final String worldId;
  final String versionId;
  final String title;
  final String shortDescription;
  final String longDescription;
  final List<String> tagCategories;
  final List<String> detailTags;
  final WorldVisibility visibility;

  // Version body
  final WorldGenre genre;
  final WorldTone tone;
  final List<String> themes;
  final String timePeriod;
  final List<PowerSystem> powerSystems;
  final String technologyLevel;
  final List<String> factions;
  final List<String> importantLocations;
  final String worldOverview;
  final String playerStartingDescription;
  final String playerStartingLocation;
  final List<String> playerStartingInventory;
  final int playerStartingHealth;
  final Difficulty? difficultyOverride;

  const PresetWorldSpec({
    required this.worldId,
    required this.versionId,
    required this.title,
    required this.shortDescription,
    required this.longDescription,
    required this.tagCategories,
    required this.detailTags,
    this.visibility = WorldVisibility.public,
    required this.genre,
    required this.tone,
    required this.themes,
    required this.timePeriod,
    required this.powerSystems,
    required this.technologyLevel,
    required this.factions,
    required this.importantLocations,
    required this.worldOverview,
    required this.playerStartingDescription,
    required this.playerStartingLocation,
    required this.playerStartingInventory,
    required this.playerStartingHealth,
    this.difficultyOverride,
  });
}

/// The five curated preset worlds shipped with the MVP (PRD §10 / Stage 4).
/// Doc ids are stable so reseeding is idempotent.
const List<PresetWorldSpec> kPresetWorlds = <PresetWorldSpec>[
  // ---------------------------------------------------------------------------
  // 1. Fantasy / grim
  // ---------------------------------------------------------------------------
  PresetWorldSpec(
    worldId: 'preset_embered_spire',
    versionId: 'v1',
    title: 'The Embered Spire',
    shortDescription:
        'A vertical city built on the back of a slumbering volcano-god.',
    longDescription:
        'Eight tiers of stone, ash and lantern-light spiral up the flank of '
        'Mount Vyrr. The high priesthood whispers that the mountain is dreaming, '
        'and that every collapse, every fissure, every red glance from the peak '
        'is the god\'s answer to a sin committed on its skin. You came up the '
        'mountain looking for someone. The mountain has been looking back.',
    tagCategories: ['exploration', 'mystery', 'combat'],
    detailTags: ['dark-fantasy', 'volcanic', 'theocracy', 'climb'],
    genre: WorldGenre.fantasy,
    tone: WorldTone.grim,
    themes: ['faith', 'sacrifice', 'cosmic-indifference'],
    timePeriod: 'Late iron age with proto-medieval theocratic rule.',
    powerSystems: [
      PowerSystem(
        name: 'Embergift',
        template: 'divine',
        prevalence: 'rare',
        sources: <String>['granted', 'divine'],
        rules:
            'Costs: Marks are paid for in years of life.\n\n'
            'Only those marked by the volcano-god can shape heat without burning. '
            'Ash-witches are feared, tolerated, and used.',
      ),
    ],
    technologyLevel:
        'Bronze tools, hand-forged steel, lantern oil, no gunpowder. Lifts of '
        'rope and counterweight connect the tiers.',
    factions: [
      'The Spire Council (high priests, control of the lifts)',
      'The Cinder Guild (smiths and ash-witches)',
      'The Long Climb (heretical sect that believes the god must be woken)',
      'Smugglers of the Eight Tier',
    ],
    importantLocations: [
      'The Mouth (summit caldera, sacred)',
      'The Brassworks (smith district, tier four)',
      'The Hanging Cathedral (tier six, where heretics are tried)',
      'The Ashfields (base of the mountain, where the dead are sown)',
      'The Cracked Lift (a half-working pulley that goes places the priests forbid)',
    ],
    worldOverview:
        'The Spire is alive and impatient. Politics is a knife fight between '
        'priests, smiths and smugglers, and every tier you climb the air gets '
        'thinner and the rules get older. Heat is currency. Marks are scars. The '
        'mountain remembers.',
    playerStartingDescription:
        'You crouch in a stone alcove near the Cracked Lift, sleeves still '
        'damp from the climb. A rope ladder sways below you into red dark, and '
        'somewhere far above a bell rings three times — a count you do not '
        'recognize. The taste of ash sits at the back of your tongue.',
    playerStartingLocation: 'Cracked Lift Alcove, Tier Three',
    playerStartingInventory: ['hooded cloak', 'iron firestriker', 'small knife', 'half a loaf'],
    playerStartingHealth: 100,
    difficultyOverride: Difficulty.standard,
  ),

  // ---------------------------------------------------------------------------
  // 2. Sci-fi / philosophical
  // ---------------------------------------------------------------------------
  PresetWorldSpec(
    worldId: 'preset_threadcaller_station',
    versionId: 'v1',
    title: 'Threadcaller Station',
    shortDescription:
        'A derelict relay post at the seam of mapped space, still answering calls.',
    longDescription:
        'Threadcaller was supposed to be decommissioned forty years ago. '
        'It is not. The reactor still hums, the lattice antenna still listens, '
        'and the logs say no human has crewed the station in two decades — yet '
        'someone keeps replying to the encrypted threads that arrive on the '
        'old channels. You signed onto the next supply run because you '
        'wanted to know who.',
    tagCategories: ['mystery', 'exploration', 'social'],
    detailTags: ['hard-sci-fi', 'derelict', 'first-contact-maybe', 'crew-of-one'],
    genre: WorldGenre.sciFi,
    tone: WorldTone.philosophical,
    themes: ['isolation', 'identity', 'what-is-listening'],
    timePeriod:
        'Roughly 240 years post-Diaspora. Most of humanity lives on rotating '
        'habitats around three star systems.',
    powerSystems: [
      PowerSystem(
        name: 'Thread comms',
        template: 'none',
        prevalence: 'unknown',
        sources: <String>['technological'],
        rules:
            'No magic. "Thread comms" are a faster-than-light messaging trick built '
            'on lattice antennae; how they actually work is classified above your pay grade.',
      ),
    ],
    technologyLevel:
        'Mature spacefaring with limited FTL communication, conventional '
        'fusion propulsion, partial cybernetics, no true AGI (or so the corporate line says).',
    factions: [
      'Helios Logistics (your employer, owns the supply run)',
      'The Listening Office (a state agency that does not officially exist)',
      'Free Habitats (anarchist rotating-station collective)',
      'Whatever is on the other end of the threads',
    ],
    importantLocations: [
      'Threadcaller Station, Lattice Ring',
      'The Long Sleep Pod (your bunk)',
      'Antenna Spire (top of the station, freezing)',
      'Archive Bay (40 years of unopened transmissions)',
      'The Outer Hull (where the silence is loudest)',
    ],
    worldOverview:
        'Space is mostly empty and mostly indifferent, but Threadcaller is '
        'neither. Reality here has slow edges. You can spend ten hours in the '
        'archive bay reading messages addressed to a name that might be yours.',
    playerStartingDescription:
        'You wake in the Long Sleep Pod with a stale taste of medical air. '
        'The cabin light is the wrong color. A console at your knee blinks a '
        'message you did not write: "GOOD. YOU CAME BACK." Outside the window, '
        'the lattice antenna is rotating, slowly, in a direction it should not be able to.',
    playerStartingLocation: 'Long Sleep Pod, Lattice Ring',
    playerStartingInventory: [
      'utility jumpsuit',
      'flashlight (low battery)',
      'tablet (corporate-locked)',
      'emergency oxygen tab x2',
    ],
    playerStartingHealth: 100,
    difficultyOverride: Difficulty.standard,
  ),

  // ---------------------------------------------------------------------------
  // 3. Horror / grim
  // ---------------------------------------------------------------------------
  PresetWorldSpec(
    worldId: 'preset_hush_at_wellpoint',
    versionId: 'v1',
    title: 'The Hush at Wellpoint',
    shortDescription:
        'A coastal village where the wells whisper at the right tide.',
    longDescription:
        'Wellpoint is a small grey-stone fishing town wedged between cliff '
        'and sea. Travellers come and stay, or come and never leave; the '
        'locals smile politely and never quite say which. The wells run '
        'sweet, the fish come in obediently, and on certain nights — when the '
        'tide drops below the third step at the old jetty — the wells '
        'whisper a name. Tonight it is yours.',
    tagCategories: ['mystery', 'social', 'survival'],
    detailTags: ['folk-horror', 'coastal', 'small-town', 'slow-burn'],
    genre: WorldGenre.horror,
    tone: WorldTone.grim,
    themes: ['complicity', 'small-town-secrets', 'wrongness'],
    timePeriod:
        'Early 20th century, fishing village. Electricity is rare, motorboats are new.',
    powerSystems: [
      PowerSystem(
        name: 'The Listening',
        template: 'eldritch',
        prevalence: 'hidden',
        sources: <String>['contractual', 'parasitic'],
        rules:
            'Costs: Borrowing the listening always demands an unnamed price.\n\n'
            'Unstated but real. The wells are old and listen. Some villagers can '
            'borrow the listening for a price they do not talk about.',
      ),
    ],
    technologyLevel:
        'Pre-industrial maritime with rare modern intrusions (a single '
        'telephone at the post office, a few oil-engine boats).',
    factions: [
      'The Council of Five (village elders, all related by blood or marriage)',
      'The Sober Brethren (the chapel, a few villagers who think it has all gone wrong)',
      'The Outsiders (you, plus whoever the next boat brings)',
      'Whatever is in the wells',
    ],
    importantLocations: [
      'The Old Jetty (counts the tide steps)',
      'The Crooked Inn (the only place you can sleep)',
      'The Chapel of Wellpoint (small, sea-salt windows)',
      'Greypool Well (the eldest of the seven)',
      'The Cliffs Above (where the road ends and people sometimes do, too)',
    ],
    worldOverview:
        'Wellpoint is polite. Wellpoint is welcoming. Wellpoint is afraid of '
        'something it has been feeding for a very long time, and it would '
        'prefer you do not ask. Nothing here is dramatic; everything here is wrong.',
    playerStartingDescription:
        'You step off the late boat onto the slick stones of the jetty. A '
        'lamp swings on its hook. A small boy with sea-grey eyes watches you '
        'without blinking and says, very softly, "they\'ve been waiting." '
        'The tide is two steps below the third.',
    playerStartingLocation: 'Old Jetty, Wellpoint',
    playerStartingInventory: [
      'travel coat',
      'small notebook and pencil',
      'pocket watch',
      'letter of introduction (sealed)',
    ],
    playerStartingHealth: 100,
    difficultyOverride: Difficulty.harsh,
  ),

  // ---------------------------------------------------------------------------
  // 4. Slice-of-life / lighthearted
  // ---------------------------------------------------------------------------
  PresetWorldSpec(
    worldId: 'preset_sunday_market',
    versionId: 'v1',
    title: 'The Sunday Market',
    shortDescription:
        'A small town with a magical weekend market and very strong opinions.',
    longDescription:
        'Every Sunday, the market square fills with stalls that should not '
        'fit there: a baker whose loaves taste like the day you ate them, a '
        'glassblower whose bottles hold a small wind apiece, a woman who '
        'sells maps to places you might already be. You\'ve just inherited '
        'your grandmother\'s stall — and her ledger of who owes whom what.',
    tagCategories: ['social', 'exploration', 'romance'],
    detailTags: ['cozy', 'small-stakes', 'magical-realism', 'town-life'],
    genre: WorldGenre.sliceOfLife,
    tone: WorldTone.lighthearted,
    themes: ['community', 'inheritance', 'small-magic'],
    timePeriod:
        'A vaguely 19th-century-ish town with electric kettles and gas lamps; '
        'time runs slightly different on Sundays.',
    powerSystems: [
      PowerSystem(
        name: 'Small magic',
        template: 'wild-magic',
        prevalence: 'common',
        sources: <String>['innate', 'learned'],
        rules:
            'Costs: Works best in handmade objects and everyday rituals.\n\n'
            'Small magic is performed in everyday objects: bread that holds a mood, '
            'thread that remembers, glass that breathes. No spellbooks. Everyone '
            'in town knows at least one knack.',
      ),
    ],
    technologyLevel:
        'Pre-modern with cosy anachronisms (steam, electricity in some buildings, no cars).',
    factions: [
      'The Market Guild (organizes Sunday, takes a small cut)',
      'The Chapel Choir (gossip distribution network)',
      'The Six Sisters of the Fountain (a tea society; do not cross them)',
      'The Out-of-Towners (people the town tolerates and benefits from)',
    ],
    importantLocations: [
      'Market Square (Sunday)',
      'Your grandmother\'s stall (third row, near the fountain)',
      'The Crooked Lane (every shop is at a slightly wrong angle)',
      'The Fountain of the Six Sisters',
      'The Old Bridge (closes by lantern at dusk)',
    ],
    worldOverview:
        'Nobody is going to try to kill you here. Many people would, however, '
        'like to know your business, owe you a favor, or borrow your stall\'s '
        'corner for an hour. The stakes are small. The feelings are big.',
    playerStartingDescription:
        'It is a sleepy Sunday dawn. You are standing in front of your '
        'grandmother\'s stall, the ledger heavy in your coat pocket. The '
        'baker two stalls over waves cheerfully and offers you a roll, '
        'on credit. The glassblower across the row pretends not to see you.',
    playerStartingLocation: 'Market Square, Stall 3',
    playerStartingInventory: [
      'your grandmother\'s ledger',
      'a tin of strong tea',
      'a key to the stall',
      'a small purse of coins',
    ],
    playerStartingHealth: 100,
    difficultyOverride: Difficulty.easy,
  ),

  // ---------------------------------------------------------------------------
  // 5. Post-apocalyptic / balanced
  // ---------------------------------------------------------------------------
  PresetWorldSpec(
    worldId: 'preset_saltbones_reach',
    versionId: 'v1',
    title: 'Saltbones Reach',
    shortDescription:
        'A salt-flat wasteland scavenged by the children of a drowned world.',
    longDescription:
        'When the seas went, they left a country behind: a cracked white '
        'plain of dried salt, fish-bones the size of buildings, and the '
        'rusted ribs of ships parked on what used to be the seabed. People '
        'still live here. They drink from condensation traps, ride scrap '
        'wind-skiffs, and trade in fresh water and rumor. Today the rumor is '
        'about you.',
    tagCategories: ['survival', 'exploration', 'combat'],
    detailTags: ['post-apoc', 'scavenger', 'water-economy', 'desolation'],
    genre: WorldGenre.postApocalyptic,
    tone: WorldTone.balanced,
    themes: ['scarcity', 'memory', 'who-owns-the-past'],
    timePeriod:
        'Roughly two centuries after the Withdrawing (an unexplained mass-evaporation event).',
    powerSystems: [
      PowerSystem(
        name: 'Salt-witch hedging',
        template: 'custom',
        prevalence: 'rare',
        sources: <String>['learned', 'technological'],
        rules:
            'Costs: Brine rituals are unreliable and dangerous in drought conditions.\n\n'
            'Most "magic" is dehydrated chemistry, scavenged tech and salt-witch '
            'hedging. Some salt-witches really do read the future in a cup of brine.',
      ),
    ],
    technologyLevel:
        'Salvage-tier industrial: solar, wind, recovered electronics. No new '
        'manufacturing capacity. Everything is repaired, never replaced.',
    factions: [
      'The Skiff Captains (own the wind-skiffs and the trade routes)',
      'The Saltkind (settled coastal-ish folk in stone towns)',
      'The Deepers (scavengers who dig into the salt-flat itself)',
      'The Brine Witches (water-readers, distrusted, indispensable)',
    ],
    importantLocations: [
      'Saltbones Reach (the central flat)',
      'Rust Wharf (a row of grounded ships turned into a town)',
      'The Ribcage (a fish-skeleton city, half-buried)',
      'Old Tide Line (where the sea last was)',
      'The Deep Pit (where the Deepers go when they don\'t come back)',
    ],
    worldOverview:
        'Saltbones is not malicious; it is indifferent and very, very dry. '
        'People die for a cup of water and live decades on a clever windmill. '
        'The biggest danger is not raiders. It is forgetting where the '
        'condensation traps are.',
    playerStartingDescription:
        'You stand on the deck of a grounded freighter that has been '
        'someone\'s house for sixty years. A wind-skiff hums in the distance. '
        'A weather-beaten kid is pointing at you, grinning, telling someone '
        'inside: "told you. It\'s the one from the rumor."',
    playerStartingLocation: 'Rust Wharf, Deck of the Anchored Mary',
    playerStartingInventory: [
      'sun-cloak',
      'half-full canteen',
      'rust knife',
      'small compass (works)',
    ],
    playerStartingHealth: 100,
    difficultyOverride: Difficulty.standard,
  ),
];
