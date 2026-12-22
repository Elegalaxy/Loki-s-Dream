// The check (design section 9). One roll from 1 to 100 against a chance gives
// one of five tiers, tested in this order: critical failure at the top of the
// range, then critical success, success, partial, and failure for the rest.
// An improvised action uses the approach's stat and is one step harder (design
// section 7), and an alarmed location makes its next check one step harder.

import {
  ACTION_CHECKS,
  APPROACH_STAT,
  CHANCE_BASE,
  CHANCE_ITEM_BONUS,
  CHANCE_MAX,
  CHANCE_MIN,
  CHANCE_PER_STAT,
  CHANCE_SKILL_BONUS,
  CRIT_FAILURE_DIVISOR,
  CRIT_FAILURE_MIN,
  CRIT_SUCCESS_DIVISOR,
  DIFFICULTY_MODIFIERS,
  DIFFICULTY_STEPS,
  GOAL_ACTION,
  PARTIAL_BAND,
  STATUS_CHECK_MODIFIERS,
} from './constants.ts'
import { alarmFlag } from './place.ts'
import { nextInt } from './rng.ts'
import type { Difficulty, GameState, Intent, RngStream, Tier, WorldDef } from './types.ts'

export function harder(difficulty: Difficulty, steps: number): Difficulty {
  const index = DIFFICULTY_STEPS.indexOf(difficulty) + steps
  return DIFFICULTY_STEPS[Math.min(DIFFICULTY_STEPS.length - 1, Math.max(0, index))]
}

export function chanceFor(state: GameState, world: WorldDef, intent: Intent): number {
  const check = ACTION_CHECKS[intent.action]
  const improvised = intent.action === 'improvise'
  const stat = improvised ? APPROACH_STAT[intent.approach ?? 'cunning'] : check.stat
  const alarmed = (state.flags[alarmFlag(state.scene.locationId)] ?? 0) > 0
  const place = world.locations[state.scene.locationId].difficulty
  const shift = place === null ? 0 : DIFFICULTY_STEPS.indexOf(place) - DIFFICULTY_STEPS.indexOf('normal')
  // An improvised action is one step harder than the normal action it stands in for.
  const base = improvised && intent.goal !== undefined ? ACTION_CHECKS[GOAL_ACTION[intent.goal]].difficulty : check.difficulty
  const difficulty = harder(base, shift + (improvised ? 1 : 0) + (alarmed ? 1 : 0))

  const outOfTide = state.dive !== null && state.dive.tide === 0
  const skilled = state.player.skills.some((id) => {
    const skill = world.skills[id]
    return skill !== undefined && (skill.actions.includes(intent.action) || (outOfTide && skill.duringTide === true))
  })
  const equipped = state.player.items.some((id) => world.items[id]?.bonus.includes(intent.action))
  const status = state.player.status.reduce((sum, entry) => sum + (STATUS_CHECK_MODIFIERS[entry.id] ?? 0), 0)

  const chance =
    CHANCE_BASE +
    CHANCE_PER_STAT * state.player.stats[stat] +
    (skilled ? CHANCE_SKILL_BONUS : 0) +
    (equipped ? CHANCE_ITEM_BONUS : 0) +
    DIFFICULTY_MODIFIERS[difficulty] +
    status
  return Math.min(CHANCE_MAX, Math.max(CHANCE_MIN, chance))
}

export function tierFor(roll: number, chance: number): Tier {
  const critFailureBand = Math.max(CRIT_FAILURE_MIN, Math.floor((100 - chance) / CRIT_FAILURE_DIVISOR))
  if (roll > 100 - critFailureBand) return 'critFailure'
  if (roll <= Math.floor(chance / CRIT_SUCCESS_DIVISOR)) return 'critSuccess'
  if (roll <= chance) return 'success'
  if (roll <= chance + PARTIAL_BAND) return 'partial'
  return 'failure'
}

/** Draws once from the given stream. */
export function rollCheck(stream: RngStream, chance: number): { roll: number; tier: Tier } {
  const roll = nextInt(stream, 1, 100)
  return { roll, tier: tierFor(roll, chance) }
}
