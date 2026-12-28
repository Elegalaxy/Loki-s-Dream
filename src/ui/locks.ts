// The ways out that a flag keeps shut, with the story's reason for each. Only a way with an authored reason is shown, and only once the
// player has heard of it. It reads the state and changes nothing.

import type { WorldContent } from '../content/index.ts'
import { NO_OPEN_WAY } from '../sim/combat.ts'
import { openExits } from '../sim/place.ts'
import type { Command, GameState } from '../sim/types.ts'

export interface LockedWay {
  /** The location the way leads to. */
  to: string
  name: string
  reason: string
}

export function lockedWays({ world, story }: WorldContent, state: GameState): LockedWay[] {
  const here = state.scene.locationId
  const set = (flag: string): boolean => (state.flags[flag] ?? 0) > 0
  // A way the screen still offers is not also listed as shut.
  const open = new Set([...openExits(state, world, here), ...state.scene.exits])
  const shut = new Set(world.locations[here].exits.map((exit) => exit.to).filter((to) => !open.has(to)))
  return [...shut].flatMap((to) => {
    const lock = story.locks[to]
    if (!lock || !set(lock.knownWhen)) return []
    return [{ to, name: lock.name, reason: lock.cases.find((entry) => set(entry.flag))?.text ?? lock.otherwise }]
  })
}

/**
 * The reason to give in place of the engine's when typed words asked for a shut
 * way, named by its place or by its door. Null leaves the engine's reason, as
 * it does when something else, such as an enemy, is what stops the player.
 */
export function lockedReason(content: WorldContent, state: GameState, command: Command, refusal: string): string | null {
  if (command.type !== 'intent' || refusal !== NO_OPEN_WAY) return null
  const { target } = command.intent
  const way = lockedWays(content, state).find(
    ({ to }) => to === target || content.world.locations[to].doorId === target,
  )
  return way ? `${way.name} is locked (${way.reason})` : null
}
