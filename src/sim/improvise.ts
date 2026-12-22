// Improvised actions (design section 7). Code picks the stat from the approach
// and resolves the goal through the matching normal action, so success can only
// reach what the scene already allows. Without a goal there is nothing to gain.
// Failure adds one complication on top of the normal cost.

import { ATTITUDE_MIN, GOAL_ACTION } from './constants.ts'
import { ACTION_RULES } from './actions.ts'
import { alarm, type ActionRule } from './effects.ts'
import { alarmFlag, enemiesAt, itemsAt, npcsAt, openExits } from './place.ts'
import { nextInt } from './rng.ts'
import type { Danger, Fact, GameState, Goal, Intent, WorldDef } from './types.ts'

const DANGERS: readonly Danger[] = ['normal', 'risky', 'lethal', 'catastrophic']

/** The label shown for an improvised action: one tier above the real odds. */
export const raiseDanger = (danger: Danger): Danger => DANGERS[Math.min(DANGERS.length - 1, DANGERS.indexOf(danger) + 1)]

/** Abilities the intent depends on that the player has neither as a skill nor an item. */
export function missingNeeds(state: GameState, intent: Intent): string[] {
  return (intent.needs ?? []).filter((need) => !state.player.skills.includes(need) && !state.player.items.includes(need))
}

/** The first thing present that the goal could be aimed at. */
function firstTarget(state: GameState, world: WorldDef, goal: Goal): string | null {
  const here = state.scene.locationId
  if (goal === 'harm') return enemiesAt(state, world, here)[0]?.id ?? null
  if (goal === 'evade' || goal === 'pass') return openExits(state, world, here)[0] ?? null
  if (goal === 'sway') return npcsAt(state, world, here)[0] ?? null
  if (goal === 'obtain') return itemsAt(state, world, here)[0] ?? null
  return null
}

export type Plan =
  /** `as` is the normal action that carries the effects, or null when there is no goal. */
  | { ok: true; as: Intent | null; rule: ActionRule }
  | { ok: false; reason: string }

const NO_EFFECT: ActionRule = { problem: () => null, apply: () => [] }

/** Whether something with this id is in the scene to be aimed at. */
function present(state: GameState, world: WorldDef, id: string): boolean {
  const here = state.scene.locationId
  return (
    id === here ||
    npcsAt(state, world, here).includes(id) ||
    enemiesAt(state, world, here).some((enemy) => enemy.id === id) ||
    itemsAt(state, world, here).includes(id) ||
    openExits(state, world, here).includes(id)
  )
}

export function planImprovise(state: GameState, world: WorldDef, intent: Intent): Plan {
  if (intent.item !== null && !state.player.items.includes(intent.item)) return { ok: false, reason: 'you are not carrying that' }
  if (intent.target !== null && !present(state, world, intent.target)) return { ok: false, reason: 'that is not here' }
  if (intent.goal === undefined) return { ok: true, as: null, rule: NO_EFFECT }

  const action = GOAL_ACTION[intent.goal]
  const as: Intent = { action, target: intent.target ?? firstTarget(state, world, intent.goal), item: null }
  if (action === 'talk') as.manner = 'persuade'
  const rule = ACTION_RULES[action]!
  const problem = rule.problem(state, world, as)
  return problem === null ? { ok: true, as, rule } : { ok: false, reason: problem }
}

/** One seeded pick among the complications that can apply now. */
export function complicate(draft: GameState, world: WorldDef, intent: Intent): Fact[] {
  const here = draft.scene.locationId
  const npcs = npcsAt(draft, world, here).filter((npc) => (draft.attitudes[npc] ?? 0) > ATTITUDE_MIN)
  const options: (() => Fact[])[] = []
  if (draft.dive && draft.dive.tide > 0) {
    options.push(() => {
      draft.dive!.tide -= 1
      return [{ kind: 'complication', what: 'tide' }, { kind: 'tide', amount: -1 }]
    })
  }
  if (!draft.flags[alarmFlag(here)]) options.push(() => alarm(draft, here))
  if (npcs.length > 0) {
    // The one being talked to takes it personally, otherwise the first one watching.
    const npc = intent.target !== null && npcs.includes(intent.target) ? intent.target : npcs[0]
    options.push(() => {
      draft.attitudes[npc] = (draft.attitudes[npc] ?? 0) - 1
      return [{ kind: 'complication', what: 'attitude' }, { kind: 'attitude', npc, delta: -1 }]
    })
  }
  return options.length === 0 ? [] : options[nextInt(draft.rng.scene, 0, options.length - 1)]()
}
