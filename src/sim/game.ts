// Starting a game, and reading what is at a location.
// Items taken and enemies put down are remembered in flags, so the world
// definition is never changed. The scene's choices are filled in by the scene
// builder; here it only lists what is present.

import { HP_START, STAT_BASE, STAT_START_MAX, STAT_START_POINTS } from './constants.ts'
import { createRng } from './rng.ts'
import { STATS, type EnemyState, type GameState, type Scene, type Stat, type WorldDef } from './types.ts'

export type CreateResult = { ok: true; state: GameState } | { ok: false; reason: string }

export const takenFlag = (locationId: string, itemId: string): string => `taken:${locationId}:${itemId}`
export const downFlag = (locationId: string, enemyId: string): string => `down:${locationId}:${enemyId}`
export const alarmFlag = (locationId: string): string => `alarm:${locationId}`
export const clueFlag = (clueId: string): string => `clue:${clueId}`
/** Hits an enemy still standing has already taken. */
export const hurtFlag = (locationId: string, enemyId: string): string => `hurt:${locationId}:${enemyId}`
export const closedFlag = (doorId: string): string => `closed:${doorId}`
/** A survival reward was paid during this stay at the location. */
export const rewardedFlag = (locationId: string): string => `rewarded:${locationId}`

/** The stat spend is untrusted: every stat in range and all starting points used. */
function statSpendProblem(stats: unknown): string | null {
  if (typeof stats !== 'object' || stats === null) return 'stats must be an object'
  const record = stats as Record<string, unknown>
  if (Object.keys(record).length !== STATS.length) return `stats must be exactly ${STATS.join(', ')}`
  let spent = 0
  for (const stat of STATS) {
    const value = record[stat]
    if (typeof value !== 'number' || !Number.isInteger(value)) return `${stat} must be a whole number`
    if (value < STAT_BASE || value > STAT_START_MAX) {
      return `${stat} must be from ${STAT_BASE} to ${STAT_START_MAX}`
    }
    spent += value - STAT_BASE
  }
  if (spent !== STAT_START_POINTS) return `spend exactly ${STAT_START_POINTS} points`
  return null
}

/** Items lying at a location: the authored ones not yet taken, then any dropped there. */
export function itemsAt(state: GameState, world: WorldDef, locationId: string): string[] {
  const taken: Record<string, number> = {}
  const authored = world.locations[locationId].items.filter((item) => {
    const flag = takenFlag(locationId, item)
    taken[item] = (taken[item] ?? 0) + 1
    return taken[item] > (state.flags[flag] ?? 0)
  })
  const dropped = state.dropped.filter((pile) => pile.locationId === locationId).flatMap((pile) => pile.items)
  return [...authored, ...dropped]
}

export function enemiesAt(state: GameState, world: WorldDef, locationId: string): EnemyState[] {
  return world.locations[locationId].enemies
    .filter((id) => !state.flags[downFlag(locationId, id)])
    .map((id) => ({ id, hits: world.enemies[id].toughness - (state.flags[hurtFlag(locationId, id)] ?? 0) }))
}

export function openExits(state: GameState, world: WorldDef, locationId: string): string[] {
  const inside = world.locations[locationId].doorId
  // A closed door cannot be entered, but whoever is inside can still move and leave.
  const shut = (to: string): boolean => {
    const door = world.locations[to].doorId
    return door !== null && door !== inside && (state.flags[closedFlag(door)] ?? 0) > 0
  }
  return world.locations[locationId].exits
    .filter((exit) => exit.requiresFlag === null || (state.flags[exit.requiresFlag] ?? 0) > 0)
    .filter((exit) => !shut(exit.to))
    .map((exit) => exit.to)
}

export function buildScene(state: GameState, world: WorldDef, locationId: string): Scene {
  const enemies = enemiesAt(state, world, locationId)
  return {
    locationId,
    mood: enemies.length > 0 ? 'active' : 'quiet',
    npcs: [...world.locations[locationId].npcs],
    enemies,
    items: itemsAt(state, world, locationId),
    exits: openExits(state, world, locationId),
    options: [],
  }
}

export function createGame(world: WorldDef, seed: string, stats: Record<Stat, number>): CreateResult {
  if (typeof seed !== 'string' || seed === '') return { ok: false, reason: 'seed must be a non-empty string' }
  const problem = statSpendProblem(stats)
  if (problem !== null) return { ok: false, reason: problem }

  const state: GameState = {
    version: 1,
    worldId: world.id,
    seed,
    rng: createRng(seed),
    turn: 0,
    phase: 'play',
    player: {
      // Fixed key order, so the hash does not depend on how the caller built the object.
      stats: { might: stats.might, agility: stats.agility, wits: stats.wits, presence: stats.presence },
      hp: HP_START,
      xp: 0,
      level: 1,
      points: 0,
      skillPicks: 0,
      skills: [],
      items: [...world.startItems],
      status: [],
    },
    flags: {},
    attitudes: Object.fromEntries(Object.values(world.npcs).map((npc) => [npc.id, npc.attitude])),
    dive: null,
    dropped: [],
    beat: { index: 0, freeTurns: 0 },
    scene: { locationId: world.startLocationId, mood: 'quiet', npcs: [], enemies: [], items: [], exits: [], options: [] },
    log: [],
    ending: null,
  }
  state.scene = buildScene(state, world, world.startLocationId)
  return { ok: true, state }
}
