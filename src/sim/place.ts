// Reading what is at a location. Items taken and enemies put down or wounded
// are remembered in flags, so the world definition is never changed.

import type { EnemyState, GameState, WorldDef } from './types.ts'

export const takenFlag = (locationId: string, itemId: string): string => `taken:${locationId}:${itemId}`
export const downFlag = (locationId: string, enemyId: string): string => `down:${locationId}:${enemyId}`
export const alarmFlag = (locationId: string): string => `alarm:${locationId}`
export const clueFlag = (clueId: string): string => `clue:${clueId}`
/** Hits an enemy still standing has already taken. */
export const hurtFlag = (locationId: string, enemyId: string): string => `hurt:${locationId}:${enemyId}`
export const closedFlag = (doorId: string): string => `closed:${doorId}`
/** A survival reward was paid during this stay at the location. */
export const rewardedFlag = (locationId: string): string => `rewarded:${locationId}`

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

/** Who is at a location now. */
export function npcsAt(state: GameState, world: WorldDef, locationId: string): string[] {
  const { npcs, npcWhen } = world.locations[locationId]
  const set = (flag: string): boolean => (state.flags[flag] ?? 0) > 0
  return npcs.filter((id) => {
    const when = npcWhen?.[id]
    return !when || ((when.requires === null || set(when.requires)) && !when.unless.some(set))
  })
}

export function enemiesAt(state: GameState, world: WorldDef, locationId: string): EnemyState[] {
  return world.locations[locationId].enemies
    .filter((id) => !state.flags[downFlag(locationId, id)])
    // A wound saved under a tougher enemy still leaves it standing with one hit.
    .map((id) => ({ id, hits: Math.max(1, world.enemies[id].toughness - (state.flags[hurtFlag(locationId, id)] ?? 0)) }))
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
