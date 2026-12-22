// The story's spine (design section 11). Beats fire once, in order, at most one
// a turn. Each fires on progress, or by itself once enough turns have been spent
// in the city, so doing nothing cannot stall the story. A beat that waits fires
// on progress only. Firing never moves the player: it sets flags, closes doors
// and puts its choices on offer.

import { BEAT_FALLBACK_TURNS, XP_BEAT } from './constants.ts'
import { awardXp } from './progress.ts'
import { closeDoor } from './tide.ts'
import type { Fact, GameState, WorldDef } from './types.ts'

/** Run once after each turn that passed. */
export function advanceBeat(draft: GameState, world: WorldDef): Fact[] {
  if (draft.dive === null) draft.beat.freeTurns += 1
  const next = world.beats[draft.beat.index]
  if (!next) return []

  const { locationId, flag } = next.trigger
  const triggered =
    (locationId === null || draft.scene.locationId === locationId) && (flag === null || (draft.flags[flag] ?? 0) > 0)
  if (!triggered && (next.waits || draft.beat.freeTurns < BEAT_FALLBACK_TURNS)) return []

  draft.beat = { index: draft.beat.index + 1, freeTurns: 0 }
  for (const set of next.sets) draft.flags[set] = 1
  if (next.closesDoor !== null) closeDoor(draft, world, next.closesDoor)
  return [{ kind: 'beat', beat: next.id }, ...awardXp(draft, XP_BEAT)]
}
