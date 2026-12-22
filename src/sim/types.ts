// The shapes of the rules engine (plan section 4) and of a world definition.
// Ids are plain strings. A world definition is passed into the sim; the sim never
// imports content. State is plain JSON, so it can be cloned, hashed and saved.

// --- Random streams ---------------------------------------------------------

export const RNG_STREAM_NAMES = ['check', 'damage', 'loot', 'scene'] as const
export type RngStreamName = (typeof RNG_STREAM_NAMES)[number]

export interface RngStream {
  a: number
  b: number
  c: number
  d: number
  spare?: number
}

export type RngState = Record<RngStreamName, RngStream>

export interface Weighted<T> {
  value: T
  weight: number
}

// --- Rules vocabulary -------------------------------------------------------

export const STATS = ['might', 'agility', 'wits', 'presence'] as const
export type Stat = (typeof STATS)[number]

export const ACTION_KINDS = [
  'attack', 'defend', 'flee', 'sneak', 'talk', 'investigate',
  'use_item', 'take', 'go', 'rest', 'improvise',
] as const
export type ActionKind = (typeof ACTION_KINDS)[number]

export type Archetype =
  | 'aggressive' | 'cautious' | 'strategic' | 'creative' | 'greedy'
  | 'gambit' | 'stealthy' | 'diplomatic' | 'exploratory'

export const APPROACHES = ['force', 'finesse', 'cunning', 'social'] as const
export type Approach = (typeof APPROACHES)[number]

export const GOALS = ['harm', 'evade', 'pass', 'learn', 'sway', 'obtain', 'protect'] as const
export type Goal = (typeof GOALS)[number]

export const MANNERS = ['persuade', 'intimidate', 'deceive', 'ask'] as const
export type Manner = (typeof MANNERS)[number]

export const TIERS = ['critSuccess', 'success', 'partial', 'failure', 'critFailure'] as const
export type Tier = (typeof TIERS)[number]

export type Danger = 'normal' | 'risky' | 'lethal' | 'catastrophic'

export type Difficulty = 'easy' | 'normal' | 'hard' | 'extreme' | 'beyond'

// --- World definition -------------------------------------------------------

export interface ExitDef {
  to: string
  /** The exit is blocked until this flag is above zero. */
  requiresFlag: string | null
}

export interface LocationDef {
  id: string
  name: string
  aliases: string[]
  zone: 'city' | 'dive'
  doorId: string | null
  /** Shifts every check here away from normal, e.g. 'hard' is one step harder. Null changes nothing. */
  difficulty: Difficulty | null
  exits: ExitDef[]
  npcs: string[]
  /** NPCs listed above who are only here some of the time. */
  npcWhen?: Record<string, { requires: string | null; unless: string[] }>
  enemies: string[]
  items: string[]
  /** Clue ids that investigating here can reveal, in order. */
  clues: string[]
}

export interface NpcDef {
  id: string
  name: string
  aliases: string[]
  attitude: number
  /** A clue this NPC gives up when talked round. */
  clue: string | null
}

export interface EnemyDef {
  id: string
  name: string
  aliases: string[]
  threat: number
  toughness: number
}

export interface ItemDef {
  id: string
  name: string
  aliases: string[]
  /** Story items never drop. */
  story: boolean
  /** Actions this item adds its bonus to while held. */
  bonus: ActionKind[]
  /** What using it does. Null when it cannot be used. A used item is consumed. */
  use: { heal: number; tide: number } | null
}

export interface SkillDef {
  id: string
  name: string
  actions: ActionKind[]
  /** Also applies to every check made while a dive has no tide left. */
  duringTide?: boolean
}

export interface ClueDef {
  id: string
  text: string
}

export interface DoorDef {
  id: string
  name: string
  aliases: string[]
  tide: number
}

/**
 * A step of the story, fired in order. It fires when the player is where its
 * trigger says with the flag set (a null part is ignored), or by itself after
 * enough turns in the city.
 */
export interface BeatDef {
  id: string
  name: string
  trigger: { locationId: string | null; flag: string | null }
  /** Flags set when it fires. */
  sets: string[]
  /** A door that is closed for good when it fires. */
  closesDoor: string | null
  /** Fires only on its trigger: the turn budget never brings it. */
  waits?: boolean
}

export interface RankDef {
  name: string
  fromLevel: number
}

export interface EndingDef {
  id: string
  name: string
}

/** The general choices the scene builder can offer, one label family each. */
export const LABEL_KEYS = [
  'attack', 'defend', 'flee', 'sneak', 'study', 'head', 'push', 'rest',
  'investigate', 'persuade', 'intimidate', 'deceive', 'ask', 'take', 'use',
] as const
export type LabelKey = (typeof LABEL_KEYS)[number]

/** A choice written for one place, and optionally one beat. */
export interface AuthoredOption {
  id: string
  locationId: string
  /** Offered only while this beat is the current one. Null is always. */
  beat: string | null
  archetype: Archetype
  intent: Intent
  label: string
  /** Its own damage on a poor roll, scaled by tier like an enemy's. */
  damage: { min: number; max: number } | null
  /**
   * A decision recorded when the choice succeeds. The choice is then no longer
   * offered. Until then it stays on offer from its beat onward.
   */
  setsFlag: string | null
  /** Not offered once any of these flags is set, e.g. the other side of a decision. */
  excludes?: string[]
  /** The ending reached when the choice succeeds. */
  ending: string | null
}

export interface WorldDef {
  id: string
  name: string
  startLocationId: string
  respawnLocationId: string
  startItems: string[]
  locations: Record<string, LocationDef>
  npcs: Record<string, NpcDef>
  enemies: Record<string, EnemyDef>
  items: Record<string, ItemDef>
  skills: Record<string, SkillDef>
  clues: Record<string, ClueDef>
  doors: Record<string, DoorDef>
  beats: BeatDef[]
  /** Lowest level first. */
  ranks: RankDef[]
  endings: Record<string, EndingDef>
  options: AuthoredOption[]
  /** Choice templates with {target} and {item} slots. */
  labels: Record<LabelKey, string[]>
  /** Item ids paid for surviving a lethal (modest) or catastrophic (mythic) action. */
  survivalRewards: { modest: string[]; mythic: string[] }
}

// --- Play -------------------------------------------------------------------

/**
 * What a choice or free text asks for. `target` is what the action is aimed at:
 * an exit (go, sneak), an NPC (talk), an item on the ground (take) or something
 * present (investigate). `item` is the held item being used (use_item).
 */
export interface Intent {
  action: ActionKind
  target: string | null
  item: string | null
  manner?: Manner
  approach?: Approach
  goal?: Goal
  /** Ability ids the action depends on, e.g. 'flight'. */
  needs?: string[]
}

export interface Option {
  id: string
  archetype: Archetype
  intent: Intent
  label: string
  /** Null when the action cannot fail, only cost something. */
  chance: number | null
  danger: Danger
}

export interface EnemyState {
  id: string
  /** Hits it can still take. */
  hits: number
}

export interface Scene {
  locationId: string
  mood: 'quiet' | 'active' | 'forced'
  npcs: string[]
  enemies: EnemyState[]
  items: string[]
  exits: string[]
  options: Option[]
}

export type Command =
  | { type: 'choose'; optionId: string }
  | { type: 'intent'; intent: Intent; confirmed: boolean }
  | { type: 'spendPoint'; stat: Stat }
  | { type: 'learnSkill'; skill: string }

/** Everything the narrator may claim happened. */
export type Fact =
  | { kind: 'damage'; who: string; amount: number }
  | { kind: 'heal'; amount: number }
  | { kind: 'itemGained' | 'itemLost' | 'itemUsed'; item: string }
  | { kind: 'moved'; to: string }
  | { kind: 'attitude'; npc: string; delta: number }
  | { kind: 'enemyHit'; enemy: string; hits: number }
  | { kind: 'enemyDown' | 'enemyFled'; enemy: string }
  /** A status gained, or worn off when `turns` is zero. */
  | { kind: 'status'; id: string; turns: number }
  | { kind: 'learned'; clue: string }
  | { kind: 'tide'; amount: number }
  | { kind: 'complication'; what: 'tide' | 'alarm' | 'attitude' }
  | { kind: 'beat'; beat: string }
  | { kind: 'decided'; flag: string }
  | { kind: 'xp'; amount: number }
  | { kind: 'levelUp'; level: number }
  | { kind: 'died' }
  | { kind: 'returned'; at: string }
  | { kind: 'cheatedDeath'; reward: string | null }
  | { kind: 'impossible'; reason: string }
  | { kind: 'ending'; id: string }

/** A refused command leaves the state unchanged. */
export type CommandResult =
  | { ok: true; turn: TurnResult }
  /** A stat point or skill was taken: no turn passes. */
  | { ok: true; turn: null }
  /** `needsConfirm` carries the label to show; send the intent again as confirmed. */
  | { ok: false; reason: string; needsConfirm?: { chance: number; danger: Danger } }

export interface TurnResult {
  turn: number
  intent: Intent
  tier: Tier | null
  roll: number | null
  chance: number | null
  danger: Danger
  facts: Fact[]
}

export interface Player {
  stats: Record<Stat, number>
  hp: number
  xp: number
  level: number
  points: number
  skillPicks: number
  skills: string[]
  items: string[]
  status: { id: string; turns: number }[]
}

export interface GameState {
  version: 1
  worldId: string
  seed: string
  rng: RngState
  turn: number
  phase: 'play' | 'ended'
  player: Player
  flags: Record<string, number>
  attitudes: Record<string, number>
  dive: { doorId: string; tide: number; overdue: number } | null
  dropped: { locationId: string; items: string[] }[]
  beat: { index: number; freeTurns: number }
  scene: Scene
  log: TurnResult[]
  ending: string | null
}
