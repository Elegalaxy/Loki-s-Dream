// Turning an intent into the rule that carries it out, shared by applyCommand
// and the scene builder so that every offered choice is one the engine accepts.

import { ACTION_RULES } from './actions.ts'
import type { ActionRule } from './effects.ts'
import { missingNeeds, planImprovise } from './improvise.ts'
import type { GameState, Intent, WorldDef } from './types.ts'

export type ActionPlan =
  /** `as` is the normal action carrying the effects, or null for an improvised one with no goal. */
  | { ok: true; as: Intent | null; rule: ActionRule }
  /** `impossible` is answered in the story; otherwise the command is refused. */
  | { ok: false; reason: string; impossible: boolean }

export function planAction(state: GameState, world: WorldDef, intent: Intent): ActionPlan {
  const missing = missingNeeds(state, intent)
  if (missing.length > 0) return { ok: false, reason: `you have no way to manage ${missing.join(' or ')}`, impossible: true }
  if (intent.action === 'improvise') {
    const plan = planImprovise(state, world, intent)
    return plan.ok ? plan : { ...plan, impossible: true }
  }
  const rule = ACTION_RULES[intent.action]!
  const problem = rule.problem(state, world, intent)
  return problem === null ? { ok: true, as: intent, rule } : { ok: false, reason: problem, impossible: false }
}
