// Honest danger labels (design section 6). A hazard lists the damage each
// outcome tier can deal. The chance of dying is found by enumerating every roll
// and every damage value, so no random numbers are drawn.

import {
  CATASTROPHIC_DEATH_CHANCE,
  ENEMY_DAMAGE_MAX_PER_THREAT,
  ENEMY_DAMAGE_MIN_PER_THREAT,
  ENEMY_DAMAGE_PERCENT,
  LETHAL_DEATH_CHANCE,
  RISKY_DAMAGE,
} from './constants.ts'
import { tierFor } from './checks.ts'
import type { Danger, Tier } from './types.ts'

/** A uniform whole number from min to max, then scaled by percent and rounded down. */
export interface DamageRange {
  min: number
  max: number
  percent: number
}

/** Damage sources per tier. All sources of a tier are dealt together. */
export type Hazard = Partial<Record<Tier, DamageRange[]>>

export const NO_HAZARD: Hazard = {}

export const scaledDamage = (rolled: number, percent: number): number => Math.floor((rolled * percent) / 100)

export function enemyHazard(threat: number): Hazard {
  const range = (percent: number): DamageRange[] => [
    { min: ENEMY_DAMAGE_MIN_PER_THREAT * threat, max: ENEMY_DAMAGE_MAX_PER_THREAT * threat, percent },
  ]
  return {
    partial: range(ENEMY_DAMAGE_PERCENT.partial),
    failure: range(ENEMY_DAMAGE_PERCENT.failure),
    critFailure: range(ENEMY_DAMAGE_PERCENT.critFailure),
  }
}

/** Total damage to its probability, over every combination of the sources. */
function damageSpread(ranges: DamageRange[]): Map<number, number> {
  let spread = new Map<number, number>([[0, 1]])
  for (const { min, max, percent } of ranges) {
    const next = new Map<number, number>()
    for (const [total, probability] of spread) {
      for (let rolled = min; rolled <= max; rolled += 1) {
        const sum = total + scaledDamage(rolled, percent)
        next.set(sum, (next.get(sum) ?? 0) + probability / (max - min + 1))
      }
    }
    spread = next
  }
  return spread
}

/** How many of the 100 rolls land on each tier. */
function tierCounts(chance: number): Map<Tier, number> {
  const counts = new Map<Tier, number>()
  for (let roll = 1; roll <= 100; roll += 1) {
    const tier = tierFor(roll, chance)
    counts.set(tier, (counts.get(tier) ?? 0) + 1)
  }
  return counts
}

/** HP gained at each tier before the damage lands. */
export type Heals = Partial<Record<Tier, number>>

/** Probability from 0 to 1 that this check takes all the remaining HP. */
export function deathChance(hp: number, chance: number, hazard: Hazard, heals: Heals = {}): number {
  let rolls = 0
  for (const [tier, count] of tierCounts(chance)) {
    for (const [damage, probability] of damageSpread(hazard[tier] ?? [])) {
      if (damage > 0 && damage >= hp + (heals[tier] ?? 0)) rolls += count * probability
    }
  }
  return rolls / 100
}

/** The most damage any reachable outcome can deal. */
export function worstDamage(chance: number, hazard: Hazard): number {
  let worst = 0
  for (const tier of tierCounts(chance).keys()) {
    const total = (hazard[tier] ?? []).reduce((sum, range) => sum + scaledDamage(range.max, range.percent), 0)
    worst = Math.max(worst, total)
  }
  return worst
}

export function dangerFor(hp: number, chance: number, hazard: Hazard, heals: Heals = {}): Danger {
  const dying = deathChance(hp, chance, hazard, heals)
  // The allowance covers floating-point error at an exact threshold.
  if (dying >= CATASTROPHIC_DEATH_CHANCE - 1e-9) return 'catastrophic'
  if (dying >= LETHAL_DEATH_CHANCE - 1e-9) return 'lethal'
  if (dying > 0 || worstDamage(chance, hazard) >= RISKY_DAMAGE) return 'risky'
  return 'normal'
}
