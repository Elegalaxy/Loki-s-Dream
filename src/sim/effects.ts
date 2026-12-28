// Changes shared by the actions. Each one mutates the draft it is given and
// reports what changed as facts, because the narrator may claim nothing else.

import { HP_MAX } from './constants.ts'
import { alarmFlag, clueFlag } from './place.ts'
import type { Fact, GameState, Intent, Tier, WorldDef } from './types.ts'

/** What a tier gives back before any damage lands. The death odds count on both. */
export interface Gains {
  heal: number
  tide: number
}

export interface ActionRule {
  /** Why the action cannot be done now, or null when it can. */
  problem(state: GameState, world: WorldDef, intent: Intent): string | null
  apply(draft: GameState, world: WorldDef, intent: Intent, tier: Tier): Fact[]
  /** Whether this tier takes the player to the target location. */
  moves?(tier: Tier): boolean
  /** A critical failure also scrapes. */
  scrapes?: boolean
  gains?(state: GameState, world: WorldDef, intent: Intent, tier: Tier): Gains
  /** The enemy that hits back, the percent of the usual damage it deals, and tiers it lets pass. */
  strike?(state: GameState, world: WorldDef, intent: Intent): { enemy: string; percent: number; spares?: readonly Tier[] } | null
}

export const costly = (tier: Tier): boolean => tier === 'partial' || tier === 'failure' || tier === 'critFailure'
export const succeeded = (tier: Tier): boolean => tier === 'critSuccess' || tier === 'success' || tier === 'partial'

export function alarm(draft: GameState, locationId: string): Fact[] {
  const flag = alarmFlag(locationId)
  if (draft.flags[flag]) return []
  draft.flags[flag] = 1
  return [{ kind: 'complication', what: 'alarm' }]
}

/** Damage to the player, never below zero HP. */
export function harm(draft: GameState, wanted: number): Fact[] {
  const amount = Math.min(wanted, draft.player.hp)
  if (amount <= 0) return []
  draft.player.hp -= amount
  return [{ kind: 'damage', who: 'player', amount }]
}

export function heal(draft: GameState, wanted: number): Fact[] {
  const amount = Math.min(wanted, HP_MAX - draft.player.hp)
  if (amount <= 0) return []
  draft.player.hp += amount
  return [{ kind: 'heal', amount }]
}

export function move(draft: GameState, to: string): Fact[] {
  draft.scene.locationId = to
  return [{ kind: 'moved', to }]
}

export function learn(draft: GameState, clue: string): Fact[] {
  if (draft.flags[clueFlag(clue)]) return []
  draft.flags[clueFlag(clue)] = 1
  return [{ kind: 'learned', clue }]
}

export function addStatus(draft: GameState, id: string, turns: number): Fact[] {
  draft.player.status = [...draft.player.status.filter((entry) => entry.id !== id), { id, turns }]
  return [{ kind: 'status', id, turns }]
}

/** One turn passes for every status already held. */
export function tickStatus(draft: GameState): Fact[] {
  const facts: Fact[] = []
  draft.player.status = draft.player.status.filter((entry) => {
    entry.turns -= 1
    if (entry.turns > 0) return true
    facts.push({ kind: 'status', id: entry.id, turns: 0 })
    return false
  })
  return facts
}
