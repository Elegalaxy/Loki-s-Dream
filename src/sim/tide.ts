// The tide clock (design section 12). A dive starts with the door's budget.
// Each action spends one and resting spends two. Once an action costs more than
// is left, the water hurts, and more on every later action until you leave.

import { TIDE_COST, TIDE_DAMAGE_STEP, TIDE_REST_COST } from './constants.ts'
import { harm } from './effects.ts'
import { closedFlag } from './place.ts'
import type { ActionKind, Fact, GameState, WorldDef } from './types.ts'

const costOf = (action: ActionKind): number => (action === 'rest' ? TIDE_REST_COST : TIDE_COST)

/**
 * The damage the tide will deal if this action ends at `destination` after
 * adding `gained` to the budget. Used for the death odds; matches spendTide.
 */
export function tideDamage(state: GameState, world: WorldDef, action: ActionKind, destination: string, gained: number): number {
  const dive = state.dive
  if (!dive || world.locations[destination].doorId !== dive.doorId) return 0
  return dive.tide + gained >= costOf(action) ? 0 : TIDE_DAMAGE_STEP * (dive.overdue + 1)
}

/** Runs after an action. Arriving at a door starts its dive for free; leaving ends it. */
export function spendTide(draft: GameState, world: WorldDef, action: ActionKind): Fact[] {
  const door = world.locations[draft.scene.locationId].doorId
  if (door === null) {
    draft.dive = null
    return []
  }
  if (draft.dive?.doorId !== door) {
    draft.dive = { doorId: door, tide: world.doors[door].tide, overdue: 0 }
    return []
  }
  const cost = costOf(action)
  const spent = Math.min(cost, draft.dive.tide)
  draft.dive.tide -= spent
  const facts: Fact[] = spent > 0 ? [{ kind: 'tide', amount: -spent }] : []
  if (spent < cost) {
    draft.dive.overdue += 1
    facts.push(...harm(draft, TIDE_DAMAGE_STEP * draft.dive.overdue))
  }
  return facts
}

/** A closed door cannot be entered again, and what was dropped inside is lost. */
export function closeDoor(draft: GameState, world: WorldDef, doorId: string): void {
  draft.flags[closedFlag(doorId)] = 1
  draft.dropped = draft.dropped.filter((pile) => world.locations[pile.locationId].doorId !== doorId)
}
