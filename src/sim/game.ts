// Starting a game. The first scene is built like every later one.

import { HP_START, STAT_BASE, STAT_START_MAX, STAT_START_POINTS } from './constants.ts'
import { createRng } from './rng.ts'
import { buildScene } from './scene.ts'
import { STATS, type GameState, type Stat, type WorldDef } from './types.ts'

export type CreateResult = { ok: true; state: GameState } | { ok: false; reason: string }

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
  buildScene(state, world, world.startLocationId)
  return { ok: true, state }
}
