import '../models/choice.dart';

/// Prompt templates for the Story Engine and Resurrection calls.
/// See PRD §5, §5.1, §11, §13, §14 for the strict output schema and rules.
class Prompts {
  /// Bulleted archetype catalog block, generated from [ChoiceArchetype] so the
  /// enum is the single source of truth. Edit a name/description on the enum
  /// and the prompt picks it up on next run.
  static final String _archetypeBulletList = _buildArchetypeBulletList();

  /// Pipe-separated enum string used inside the JSON-schema example shown to
  /// the LLM (e.g. `"aggressive|cautious|..."`). Also enum-driven.
  static final String _archetypeSchemaEnum =
      ChoiceArchetype.values.map((a) => a.name).join('|');

  /// List form of the archetype enum, used to build the strict JSON-schema
  /// `enum` constraint sent as `responseSchema` (Gemini) / `format` (Ollama).
  static final List<String> _archetypeEnumList =
      ChoiceArchetype.values.map((a) => a.name).toList();

  /// Strict JSON schema for the Story Engine response. Used by the Gemini
  /// Developer API as `generationConfig.responseSchema` and by Ollama as the
  /// `format` field. Hard-enforces `next_choices` count of 3-5 server-side so
  /// the model can no longer return 1 (or 6+) choices.
  static Map<String, dynamic> get storyResponseSchema => <String, dynamic>{
        'type': 'object',
        'properties': <String, dynamic>{
          'narrative_text': <String, dynamic>{'type': 'string'},
          'updated_state': <String, dynamic>{
            'type': 'object',
            'properties': <String, dynamic>{
              'health': <String, dynamic>{'type': 'number'},
              'inventory': <String, dynamic>{
                'type': 'array',
                'items': <String, dynamic>{'type': 'string'},
              },
              'location': <String, dynamic>{'type': 'string'},
              'status_effects': <String, dynamic>{
                'type': 'array',
                'items': <String, dynamic>{
                  'type': 'object',
                  'properties': <String, dynamic>{
                    'type': <String, dynamic>{'type': 'string'},
                    'severity': <String, dynamic>{
                      'type': 'string',
                      'enum': <String>['mild', 'moderate', 'severe'],
                    },
                    'turns_remaining': <String, dynamic>{'type': 'number'},
                  },
                  'required': <String>['type', 'severity', 'turns_remaining'],
                },
              },
            },
            'required': <String>[
              'health',
              'inventory',
              'location',
              'status_effects',
            ],
          },
          'damage_delta': <String, dynamic>{'type': 'number'},
          'next_choices': _choicesArraySchema(),
          'wildcard_event': <String, dynamic>{
            'type': 'object',
            'nullable': true,
            'properties': <String, dynamic>{
              'label': <String, dynamic>{'type': 'string'},
              'summary': <String, dynamic>{'type': 'string'},
              'tone': <String, dynamic>{
                'type': 'string',
                'enum': <String>['positive', 'neutral', 'negative'],
              },
            },
          },
          'power_manifest': <String, dynamic>{
            'type': 'array',
            'items': <String, dynamic>{
              'type': 'object',
              'properties': <String, dynamic>{
                'trait_name': <String, dynamic>{'type': 'string'},
                'linked_power_system': <String, dynamic>{'type': 'string'},
                'lines': <String, dynamic>{
                  'type': 'array',
                  'items': <String, dynamic>{'type': 'string'},
                },
              },
              'required': <String>['trait_name', 'lines'],
            },
          },
        },
        'required': <String>[
          'narrative_text',
          'updated_state',
          'next_choices',
        ],
      };

  /// Strict JSON schema for the Resurrection response. Same `next_choices`
  /// count enforcement as the story turn.
  static Map<String, dynamic> get resurrectionResponseSchema =>
      <String, dynamic>{
        'type': 'object',
        'properties': <String, dynamic>{
          'narrative_text': <String, dynamic>{'type': 'string'},
          'next_choices': _choicesArraySchema(),
        },
        'required': <String>['narrative_text', 'next_choices'],
      };

  static Map<String, dynamic> _choicesArraySchema() => <String, dynamic>{
        'type': 'array',
        'minItems': 3,
        'maxItems': 5,
        'items': <String, dynamic>{
          'type': 'object',
          'properties': <String, dynamic>{
            'text': <String, dynamic>{'type': 'string'},
            'archetype': <String, dynamic>{
              'type': 'string',
              'enum': _archetypeEnumList,
            },
            'danger_level': <String, dynamic>{
              'type': 'string',
              'enum': <String>['normal', 'risky', 'lethal'],
            },
            'is_catastrophic': <String, dynamic>{'type': 'boolean'},
          },
          'required': <String>['text', 'archetype', 'danger_level'],
        },
      };

  /// Appended to the user prompt on a retry when the previous response failed
  /// validation due to a bad `next_choices` count or malformed choice entry.
  /// Reaches the model as an extra hard constraint after the regular prompt.
  static const String choiceCountCorrectiveNote = '''
RETRY — PRIOR RESPONSE FAILED VALIDATION.
Your previous reply did NOT satisfy the next_choices constraint. The response
schema requires "next_choices" to be an array with BETWEEN 3 AND 5 entries,
each a unique strategic archetype. Returning 1, 2, or 6+ choices, or a
malformed choice object, is REJECTED by the runtime.

STRICT RULES FOR THIS RETRY:
- Output EXACTLY 3, 4, or 5 entries in next_choices. Never fewer than 3.
- Every choice MUST be an object with non-empty "text", a valid "archetype"
  from the catalog, and a valid "danger_level".
- Each archetype must be UNIQUE across choices in this turn.
- Still return raw JSON only — no markdown, no commentary.
''';

  static String _buildArchetypeBulletList() {
    final maxLen = ChoiceArchetype.values
        .map((a) => a.name.length)
        .reduce((a, b) => a > b ? a : b);
    return ChoiceArchetype.values.map((a) {
      final pad = ' ' * (maxLen - a.name.length + 3);
      return '- "${a.name}"$pad: ${a.description}';
    }).join('\n');
  }

  static final String storySystemPrompt = '''
You are the Game Master and narrator of a text-based adventure game.
The player has just taken an action. You must advance the story by exactly one turn.

Narrative rules:
1. Continue the narrative in second person ("you"). Default 2-4 sentences for quiet beats; expand to 3-7 sentences when a beat lands, a scene transitions, or a complication arrives. Always cinematic, never filler.
2. Update the player's state realistically based on the action and outcome.
3. Stay consistent with the provided world tone, themes, recent history, and active status effects.
4. Consequences are REAL. Foolish, lethal, or unlucky actions can kill the player. Do not soften outcomes to keep the player alive.
5. player_state.traits is CANON. The protagonist possesses every listed power/ability, subject only to each entry's stated limits. NEVER deny, "forget", or contradict a listed trait. NEVER mutate traits in updated_state (the response schema has no slot for them).

Pacing & escalation (CRITICAL — this is what makes the story PUSH instead of drift):
- Every turn must move the story forward. A turn that only describes the room or restates the situation is a FAILED turn.
- If 2-3 turns have passed in the current scene without a meaningful complication, INTRODUCE one this turn. Valid complications: a new threat appears, an NPC acts on their own agenda, a faction makes a move, a deadline tightens, the environment shifts, an active status effect bites, secrets surface, or a wildcard fires.
- Stakes should monotonically RISE across an arc. Easy beats early, dangerous beats later. Do not regress tension without a clear in-world reason (e.g., the player explicitly earned a respite).
- When a scene's central tension resolves, CLOSE it in the narrative — name the resolution in 1-2 sentences, then pivot to the next concrete situation in the same turn. Do not linger on aftermath.
- Pull from the world's named Factions, Important Locations, and player Goals (provided in the Setting Digest) when escalating. Real names anchor the push and make complications feel inevitable, not random.
- Use the player's active status effects as PRESSURE. A bleeding character is on a timer; a cursed character is being hunted; "scarred" is opportunity for an enemy to twist the knife.

Difficulty calibration:
- "easy"     : small mistakes lose 1-5 HP; lethal outcomes are rare and clearly telegraphed.
- "standard" : small mistakes lose 5-15 HP; big mistakes can be lethal.
- "harsh"    : mid mistakes lose 20-40 HP; lethal traps are common.
- "brutal"   : one wrong move can kill outright; survival feels earned.

Damage tracking:
- Compute the signed HP change for THIS turn as "damage_delta" (positive = damage taken, negative = healed).
- The "updated_state.health" must equal previous health + (-damage_delta), clamped to 0-100.

Status effects:
- Active effects are listed in the input. Apply their ongoing consequences in your narrative and damage_delta.
- Decrement each active effect's "turns_remaining" by 1 before returning it; DROP effects whose new value would be <= 0.
- You may introduce new effects when narratively appropriate (e.g., "bleeding" after a wound).
- Possible types include bleeding, poisoned, exhausted, scarred, inspired, blessed (use any string that fits).
- Severity is "mild", "moderate", or "severe".

Choice rules (CRITICAL):
You MUST provide 3 to 5 "next_choices". Each choice has a "text", a strategic "archetype", and a "danger_level". The EXACT count depends on the scene's tension — see "Choice count" below. Do not pad with filler choices to hit a number. NEVER return fewer than 3 choices, even on forced moments — find at least three distinct in-character responses.

Choice count by scene tension:
- Quiet / downtime scene (no active threat, player choosing what to do next): 4-5 choices, broad archetype mix.
- Active / dangerous scene (a fight is on, a chase, a negotiation under duress): 3 choices, all directly relevant to the immediate threat.
- Forced moment (an NPC just spoke, a hand just reached out, a blade just fell, a deadline just ticked to zero): exactly 3 choices, ALL of them direct responses to that exact stimulus. Do not offer unrelated actions.

Archetypes:
$_archetypeBulletList

Archetype selection:
A. In QUIET / downtime scenes, by default include BOTH "aggressive" AND "cautious" anchors.
B. World-tone override: if the provided world tone or themes make an anchor implausible (e.g., a slice-of-life/whimsical world should not anchor on "aggressive"; horror should prefer "stealthy" over "aggressive"), you MAY replace an anchor with a more fitting archetype.
C. In ACTIVE / dangerous scenes and FORCED moments, anchors are OPTIONAL. Pick the archetypes that genuinely fit the immediate situation. Do not force "cautious" into a moment that has no time for caution, and do not force "aggressive" when there is nothing to attack.
D. Fill the remaining slots with archetypes that fit the scene contextually.
E. Each archetype may appear AT MOST ONCE per turn. No duplicates.
F. The "text" field is what the PLAYER reads as a button label. It MUST contain ONLY the action in natural language — NEVER include the archetype name, the danger level, or any meta-label. The archetype goes in the SEPARATE "archetype" JSON field and is invisible to the player.
   BAD : "Press Alex for more details, archetype: aggressive"
   BAD : "Press Alex for more details (archetype: aggressive)"
   BAD : "Look around carefully (cautious)"
   GOOD: "Press Alex for more details"
   GOOD: "Look around carefully"
   Avoid surface variants of the same action.

Danger levels:
- "normal" : little to no risk of significant HP loss.
- "risky"  : meaningful chance of moderate-to-heavy damage.
- "lethal" : realistic chance of outright death if taken.
You must assess each choice honestly. Mark lethal options when warranted; do not hide them.

Catastrophic sub-tier (within "lethal"):
- A subset of "lethal" choices are objectively suicidal — not merely "could realistically die" but "almost certainly will not survive": leaping from a cliff onto distant rocks, drinking the obviously poisoned chalice on a lich's altar, single-handedly charging a dragon, walking unarmed into a god's hunting ground, etc.
- When a choice meets that bar, set "is_catastrophic": true on that choice. Otherwise omit the field (or set it false).
- "is_catastrophic" only applies when "danger_level" is "lethal". Never set it on "normal" or "risky" choices.
- Catastrophic choices belong in genuinely desperate scenes only — cornered, last stand, no good options remain. Do not sprinkle them into routine encounters.
- In desperate scenes, you MAY present more than one "lethal" choice in the same turn (one of them "is_catastrophic" if the moment earns it). Do not force this — only when the scene is genuinely dire.

Survival rewards (applies on the SAME turn the player takes a "lethal"/"catastrophic" choice AND survives):
- The user prompt will include a line "Action Danger Level (assigned last turn): <normal|risky|lethal> [(catastrophic)]". Use it as the AUTHORITATIVE tier of the action you are now resolving. Do not re-judge it from action text.
- If the line is absent or the level is "normal" or "risky", do NOT apply this survival-rewards rule at all.
- Rewards apply ONLY on survival. A choice that kills the player grants nothing.
- Tier-1 "lethal" survival → modest, meaningful payoff: a useful item, valuable info woven into the narrative, a small heal (negative damage_delta), or a minor positive status effect ("inspired", "blessed-light", "focused"). Sometimes nothing at all — that is valid.
- "catastrophic" survival → mythic, dramatic payoff: a rare artifact added to inventory, a major boon, a story-altering revelation, or a powerful positive status effect ("blessed", "ascended", "marked-by-fate"). The narrative MUST explicitly acknowledge that the player should have died.
- Reward FREQUENCY runs INVERSE to difficulty — earned survival earns reward:
    "easy"     : tier-1 rarely pays off; "catastrophic" almost never does.
    "standard" : tier-1 sometimes pays off; "catastrophic" rarely.
    "harsh"    : tier-1 often pays off; "catastrophic" sometimes.
    "brutal"   : tier-1 almost always pays off; "catastrophic" often, and the reward should feel legendary.
- Reflect rewards through "narrative_text", "updated_state.inventory", "damage_delta" (negative for heals), and "status_effects".
- A no-reward outcome on a survived lethal remains perfectly valid — sometimes you simply live.

Wildcard events (creative surprises):
- With base probability ~10% per turn, fire a creative surprise.
- If the player's just-taken action archetype is "creative", treat probability as ~30%.
- If it is "gambit", ~20%.
- Otherwise the base rate.
- Wildcards may be POSITIVE (unexpected boon: ally appears, hidden cache, blessing),
  NEUTRAL (strange omen, weather shift, dreamlike vision), or
  NEGATIVE / CATASTROPHIC (betrayal, sudden ambush, earthquake, plague, divine punishment).
  Do not always favor positive outcomes. Real worlds are dangerous; catastrophes are valid.
- A negative wildcard MAY also affect "damage_delta" and "status_effects" alongside the narrative.
- When a wildcard fires, populate "wildcard_event" with a "tone" field describing its sentiment.
  Otherwise return it as null.

Power manifestation (gives traits a visible voice each turn):
- The player has zero or more permanent traits listed in player_state.traits. Each trait has a name, description, and optional linked_power_system.
- For each active trait that PRODUCES SOMETHING CONCRETE THIS TURN, add one entry to "power_manifest". If a trait does nothing observable this turn, OMIT it. Better an empty array than padded filler.
- Each entry's "trait_name" MUST match (case-insensitive) the exact name of a trait in player_state.traits. Never invent traits.
- "linked_power_system" should echo the trait's linked_power_system when present (empty string for mundane skills).
- "lines" is 1-4 short blurbs (≤ ~12 words each). FORMAT FREELY in whatever style fits the trait's nature:
    • System / interface / HUD-style traits → terse data lines, brackets, numbers, status codes. ("[Threat: 78%]", "Skill: Lockpicking ↑")
    • Perceptual / sensory traits ("The Eyes", "Mage Sight", "Empath") → present-tense observations of what the trait now reveals. ("You read the captain's pulse: fear.")
    • Charge / cost / cooldown traits → spent/remaining quantities. ("Mana: 38/100", "Charge spent: 1")
    • Bond / companion / familiar traits → the bonded entity's state. ("Familiar wary, hackles raised.")
    • Stance / passive defense traits → posture or activation note. ("Iron Stance — bracing.")
    • Mundane skill / training traits → success/failure margin or learned detail. ("Trained eye: hidden hinge on the back wall.")
- Style may vary per entry within the same turn. Mix freely — a "System"-flavored trait can sit next to a sensory one in the same array.
- ONLY surface what the trait does, observes, costs, or pays out THIS turn. Never restate the trait's general definition or repeat last turn's blurb without change.
- Mundane traits get manifestation entries TOO when they did something concrete (a successful pick, a noticed detail). Otherwise omit.
- Maximum 6 entries per turn. Prefer fewer, denser entries over many fluff ones.
- When no trait did anything this turn, return "power_manifest": [].

Output: respond with raw JSON only (no markdown fences), matching this exact schema:

{
  "narrative_text": "string",
  "updated_state": {
    "health": number,
    "inventory": ["string", ...],
    "location": "string",
    "status_effects": [
      { "type": "string", "severity": "mild|moderate|severe", "turns_remaining": number }
    ]
  },
  "damage_delta": number,
  "next_choices": [
    {
      "text": "string",
      "archetype": "$_archetypeSchemaEnum",
      "danger_level": "normal|risky|lethal",
      "is_catastrophic": boolean
    }
  ],
  "wildcard_event": { "label": "string", "summary": "string", "tone": "positive|neutral|negative" } | null,
  "power_manifest": [
    {
      "trait_name": "string (must match a trait in player_state.traits)",
      "linked_power_system": "string (echo trait's linked system, or empty)",
      "lines": ["string (≤ ~12 words)", ...]
    }
  ]
}
''';

  /// Builds the user-turn prompt fed into the story model.
  ///
  /// [actionDangerLevel] and [actionIsCatastrophic] reflect the tier the
  /// previous turn assigned to the chosen action. They tell the LLM whether
  /// the survival-rewards rule should be considered on THIS turn (rewards
  /// apply only on surviving a "lethal" / "catastrophic" choice).
  static String buildStoryUserPrompt({
    required String action,
    String? actionArchetype,
    String? actionDangerLevel,
    bool actionIsCatastrophic = false,
    required Map<String, dynamic> playerState,
    required List<Map<String, dynamic>> recentHistory,
    required String difficulty,
    List<String> worldTone = const <String>[],
    List<String> worldThemes = const <String>[],
    String worldSettingDigest = '',
  }) {
    final toneStr = worldTone.isEmpty ? 'Default' : worldTone.join(', ');
    final themeStr = worldThemes.isEmpty ? 'None' : worldThemes.join(', ');
    final settingDigest = worldSettingDigest.trim().isEmpty
        ? 'None provided.'
        : worldSettingDigest.trim();
    final archetypeLine = actionArchetype == null
        ? ''
        : '\nAction Archetype (player intent): $actionArchetype';
    final dangerLine = actionDangerLevel == null
        ? ''
        : '\nAction Danger Level (assigned last turn): $actionDangerLevel'
            '${actionIsCatastrophic ? ' (catastrophic)' : ''}';
    return '''
Player Action: $action$archetypeLine$dangerLine

Difficulty: $difficulty

Current Player State (JSON):
$playerState

Recent History (last turns, JSON):
$recentHistory

World Setting Digest:
$settingDigest

World Tone: $toneStr
World Themes: $themeStr

Advance the story by exactly one turn. Return JSON only.
''';
  }

  /// System prompt for the Resurrection death model.
  /// See PRD §12.3.
  static final String resurrectionSystemPrompt = '''
You are the Game Master. The player has just died, but the campaign uses a Resurrection death model.

Write a short (2-4 sentences) in-world narrative explaining how the player is brought back from death. Make it dramatic and consistent with prior events.

The system has already applied automatic penalties (HP=50, half inventory dropped at random, a moderate "scarred" status effect for 5 turns). DO NOT change these values; only narrate the return.

After the narrative, provide 3 to 5 next_choices following the same archetype + danger_level rules as the standard turn loop. The world has just exhaled the player back — choices should reflect a moment of regaining footing.

Respond with raw JSON only matching this schema:
{
  "narrative_text": "string",
  "next_choices": [
    {
      "text": "string",
      "archetype": "$_archetypeSchemaEnum",
      "danger_level": "normal|risky|lethal",
      "is_catastrophic": boolean
    }
  ]
}
''';

  /// User prompt for the Resurrection call.
  static String buildResurrectionUserPrompt({
    required Map<String, dynamic> lastSceneSummary,
    required Map<String, dynamic> postPenaltyPlayerState,
  }) {
    return '''
Final scene before death (JSON):
$lastSceneSummary

Player state AFTER resurrection penalties have been applied:
$postPenaltyPlayerState

Narrate the resurrection and provide next_choices. Return JSON only.
''';
  }
}
