// One save slot per world (design decision D5): the game state, with the prose
// beside it, as versioned JSON under that world's key. A save is untrusted input. Loading checks
// the size, the version and the shape of everything the game reads, resolves
// every id against the world, and gives a reason instead of throwing. A save
// that does not load is left alone unless the caller says to replace it. The
// parsed state is returned as it is, so its key order, and so its hash, survive.

import type {
  ActionKind,
  Approach,
  Archetype,
  Danger,
  Fact,
  GameState,
  Goal,
  Manner,
  Tier,
  WorldDef,
} from '../sim/types.ts'

/** The first world's key, unchanged from when there was only one. */
export const SAVE_KEY = 'lokis-dream.save.v1'
export const saveKey = (worldId: string): string => (worldId === 'ebbDoors' ? SAVE_KEY : `${SAVE_KEY}.${worldId}`)
export const SAVE_VERSION = 1
/** Characters. A long game is well under a tenth of this. */
export const MAX_SAVE_LENGTH = 2_000_000

export type KeyValue = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>

/**
 * Why a turn shows the plain account when model prose was wanted. `waiting` is
 * prose that had not arrived when the save was written.
 */
export const PLAIN_REASONS = [
  'waiting', 'rejected', 'auth', 'credit', 'rateLimit', 'network', 'timeout', 'refusal', 'truncated', 'badOutput',
] as const
export type PlainReason = (typeof PLAIN_REASONS)[number]

export interface ProseEntry {
  turn: number
  text: string
  plain?: PlainReason
}

export type SaveProblem = 'tooLarge' | 'corrupt' | 'oldVersion' | 'newVersion' | 'unreadable'

export type LoadResult =
  | { ok: true; state: GameState; transcript: ProseEntry[] }
  | { ok: false; problem: SaveProblem; reason: string }

export type WriteResult = { ok: true } | { ok: false; reason: string }

const ACTIONS: Record<ActionKind, true> = {
  attack: true, defend: true, flee: true, sneak: true, talk: true, investigate: true,
  use_item: true, take: true, go: true, rest: true, improvise: true,
}
const ARCHETYPES: Record<Archetype, true> = {
  aggressive: true, cautious: true, strategic: true, creative: true, greedy: true,
  gambit: true, stealthy: true, diplomatic: true, exploratory: true,
}
const APPROACHES: Record<Approach, true> = { force: true, finesse: true, cunning: true, social: true }
const GOALS: Record<Goal, true> = { harm: true, evade: true, pass: true, learn: true, sway: true, obtain: true, protect: true }
const MANNERS: Record<Manner, true> = { persuade: true, intimidate: true, deceive: true, ask: true }
const TIERS: Record<Tier, true> = { critSuccess: true, success: true, partial: true, failure: true, critFailure: true }
const DANGERS: Record<Danger, true> = { normal: true, risky: true, lethal: true, catastrophic: true }

/** The text and number fields each kind of fact must carry. */
const FACTS: Record<Fact['kind'], { text?: string[]; number?: string[] }> = {
  damage: { text: ['who'], number: ['amount'] },
  heal: { number: ['amount'] },
  itemGained: { text: ['item'] },
  itemLost: { text: ['item'] },
  itemUsed: { text: ['item'] },
  moved: { text: ['to'] },
  attitude: { text: ['npc'], number: ['delta'] },
  enemyHit: { text: ['enemy'], number: ['hits'] },
  enemyDown: { text: ['enemy'] },
  enemyFled: { text: ['enemy'] },
  status: { text: ['id'], number: ['turns'] },
  learned: { text: ['clue'] },
  tide: { number: ['amount'] },
  complication: { text: ['what'] },
  beat: { text: ['beat'] },
  decided: { text: ['flag'] },
  xp: { number: ['amount'] },
  levelUp: { number: ['level'] },
  died: {},
  returned: { text: ['at'] },
  cheatedDeath: {},
  impossible: { text: ['reason'] },
  ending: { text: ['id'] },
}

/** Thrown inside the checks only; parseSave turns it into a reason. */
class Invalid extends Error {}

type Obj = Record<string, unknown>

function need(holds: boolean, what: string): void {
  if (!holds) throw new Invalid(what)
}

function obj(value: unknown, what: string): Obj {
  need(typeof value === 'object' && value !== null && !Array.isArray(value), what)
  return value as Obj
}

function list(value: unknown, what: string): unknown[] {
  need(Array.isArray(value), what)
  return value as unknown[]
}

const whole = (value: unknown, what: string, min = 0): void =>
  need(Number.isSafeInteger(value) && (value as number) >= min, what)

const text = (value: unknown, what: string): void => need(typeof value === 'string', what)

const oneOf = (table: object, value: unknown, what: string): void =>
  need(typeof value === 'string' && Object.hasOwn(table, value), what)

function ids(table: object, value: unknown, what: string): void {
  for (const id of list(value, what)) oneOf(table, id, what)
}

function numbers(value: unknown, what: string): void {
  for (const entry of Object.values(obj(value, what))) need(Number.isFinite(entry), what)
}

function intent(value: unknown, what: string): void {
  const found = obj(value, what)
  oneOf(ACTIONS, found.action, what)
  for (const key of ['target', 'item']) need(found[key] === null || typeof found[key] === 'string', what)
  if (found.manner !== undefined) oneOf(MANNERS, found.manner, what)
  if (found.approach !== undefined) oneOf(APPROACHES, found.approach, what)
  if (found.goal !== undefined) oneOf(GOALS, found.goal, what)
  if (found.needs !== undefined) for (const id of list(found.needs, what)) text(id, what)
}

function logEntry(value: unknown): void {
  const entry = obj(value, 'log')
  whole(entry.turn, 'log turn')
  intent(entry.intent, 'log action')
  if (entry.tier !== null) oneOf(TIERS, entry.tier, 'log outcome')
  for (const key of ['roll', 'chance']) need(entry[key] === null || Number.isFinite(entry[key]), 'log roll')
  oneOf(DANGERS, entry.danger, 'log danger')
  for (const raw of list(entry.facts, 'log facts')) {
    const fact = obj(raw, 'log fact')
    oneOf(FACTS, fact.kind, 'log fact')
    const fields = FACTS[fact.kind as Fact['kind']]
    for (const key of fields.text ?? []) text(fact[key], 'log fact')
    for (const key of fields.number ?? []) need(Number.isFinite(fact[key]), 'log fact')
  }
}

function checkState(value: unknown, world: WorldDef): void {
  const state = obj(value, 'state')
  need(state.worldId === world.id, 'it belongs to another world')
  text(state.seed, 'seed')
  const rng = obj(state.rng, 'random streams')
  for (const name of ['check', 'damage', 'loot', 'scene']) {
    const stream = obj(rng[name], 'random streams')
    for (const key of ['a', 'b', 'c', 'd']) {
      whole(stream[key], 'random streams')
      need((stream[key] as number) <= 0xffffffff, 'random streams')
    }
    need(stream.spare === undefined || Number.isFinite(stream.spare), 'random streams')
  }
  whole(state.turn, 'turn')
  need(state.phase === 'play' || state.phase === 'ended', 'phase')

  const player = obj(state.player, 'player')
  const stats = obj(player.stats, 'stats')
  for (const stat of ['might', 'agility', 'wits', 'presence']) whole(stats[stat], 'stats', 1)
  whole(player.hp, 'HP', 1)
  whole(player.level, 'level', 1)
  for (const key of ['xp', 'points', 'skillPicks']) whole(player[key], key)
  ids(world.skills, player.skills, 'skills')
  ids(world.items, player.items, 'inventory')
  for (const raw of list(player.status, 'statuses')) {
    const status = obj(raw, 'statuses')
    text(status.id, 'statuses')
    whole(status.turns, 'statuses')
  }

  numbers(state.flags, 'flags')
  numbers(state.attitudes, 'attitudes')
  if (state.dive !== null) {
    // The reason is shown to the player, so it names no world's own words.
    const dive = obj(state.dive, 'clock')
    oneOf(world.doors, dive.doorId, 'clock')
    whole(dive.tide, 'clock')
    whole(dive.overdue, 'clock')
  }
  for (const raw of list(state.dropped, 'dropped items')) {
    const pile = obj(raw, 'dropped items')
    oneOf(world.locations, pile.locationId, 'dropped items')
    ids(world.items, pile.items, 'dropped items')
  }
  const beat = obj(state.beat, 'story')
  whole(beat.index, 'story')
  need((beat.index as number) <= world.beats.length, 'story')
  whole(beat.freeTurns, 'story')

  const scene = obj(state.scene, 'scene')
  oneOf(world.locations, scene.locationId, 'location')
  need(['quiet', 'active', 'forced'].includes(scene.mood as string), 'scene')
  ids(world.npcs, scene.npcs, 'people here')
  ids(world.items, scene.items, 'items here')
  ids(world.locations, scene.exits, 'ways out')
  for (const raw of list(scene.enemies, 'enemies')) {
    const enemy = obj(raw, 'enemies')
    oneOf(world.enemies, enemy.id, 'enemies')
    whole(enemy.hits, 'enemies', 1)
  }
  for (const raw of list(scene.options, 'choices')) {
    const option = obj(raw, 'choices')
    text(option.id, 'choices')
    text(option.label, 'choices')
    oneOf(ARCHETYPES, option.archetype, 'choices')
    oneOf(DANGERS, option.danger, 'choices')
    need(option.chance === null || Number.isFinite(option.chance), 'choices')
    intent(option.intent, 'choices')
  }
  for (const entry of list(state.log, 'log')) logEntry(entry)
  if (state.ending !== null) oneOf(world.endings, state.ending, 'ending')
}

const fail = (problem: SaveProblem, reason: string): LoadResult => ({ ok: false, problem, reason })

export function serializeSave(state: GameState, transcript: ProseEntry[]): string {
  return JSON.stringify({ version: SAVE_VERSION, state, transcript })
}

export function parseSave(raw: string, world: WorldDef): LoadResult {
  if (raw.length > MAX_SAVE_LENGTH) return fail('tooLarge', 'The save is too large to be one of this game’s.')
  try {
    const save = obj(JSON.parse(raw), 'not a save')
    if (typeof save.version === 'number' && save.version > SAVE_VERSION) {
      return fail('newVersion', 'The save is from a newer version of the game.')
    }
    if (save.version !== SAVE_VERSION) return fail('oldVersion', 'The save is from an old version that can no longer be read.')
    checkState(save.state, world)
    const transcript = list(save.transcript, 'story text').map((value): ProseEntry => {
      const entry = obj(value, 'story text')
      whole(entry.turn, 'story text')
      text(entry.text, 'story text')
      const plain = PLAIN_REASONS.find((reason) => reason === entry.plain)
      need(entry.plain === undefined || plain !== undefined, 'story text')
      return { turn: entry.turn as number, text: entry.text as string, ...(plain && { plain }) }
    })
    return { ok: true, state: save.state as GameState, transcript }
  } catch (error) {
    const what = error instanceof Invalid ? ` (${error.message})` : ''
    return fail('corrupt', `The save is damaged and cannot be read${what}.`)
  }
}

/** Null when there is no save. */
export function loadSave(storage: KeyValue, world: WorldDef): LoadResult | null {
  try {
    const raw = storage.getItem(saveKey(world.id))
    return raw === null ? null : parseSave(raw, world)
  } catch {
    return fail('unreadable', 'The browser would not let the game read its save.')
  }
}

/** Saves carry no time, so the world played last is kept beside them. */
export const LAST_WORLD_KEY = 'lokis-dream.lastWorld'

export function loadLastWorld(storage: KeyValue): string | null {
  try {
    return storage.getItem(LAST_WORLD_KEY)
  } catch {
    return null
  }
}

export function writeLastWorld(storage: KeyValue, worldId: string): void {
  try {
    storage.setItem(LAST_WORLD_KEY, worldId)
  } catch {
    // Only a convenience; the save itself reports storage trouble.
  }
}

/** `replace` overwrites a save that does not load; ask the player before passing it. */
export function writeSave(
  storage: KeyValue,
  world: WorldDef,
  state: GameState,
  transcript: ProseEntry[],
  replace = false,
): WriteResult {
  const existing = replace ? null : loadSave(storage, world)
  if (existing && !existing.ok) return { ok: false, reason: `${existing.reason} It has not been overwritten.` }
  const raw = serializeSave(state, transcript)
  // Never write what could not be loaded again.
  if (raw.length > MAX_SAVE_LENGTH) return { ok: false, reason: 'The game is too large to save.' }
  try {
    storage.setItem(saveKey(world.id), raw)
    return { ok: true }
  } catch {
    return { ok: false, reason: 'The browser would not store the save.' }
  }
}
