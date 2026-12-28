// The real odds of an action: its chance, and how likely it is to kill. Every
// source of damage in the turn is listed here in the order applyCommand deals it
// (strike or authored hazard, then the tide), after anything the tier heals.

import { chanceFor } from './checks.ts'
import { damagePercent } from './combat.ts'
import { ENEMY_DAMAGE_MAX_PER_THREAT, ENEMY_DAMAGE_MIN_PER_THREAT, HP_MAX } from './constants.ts'
import { dangerFor, deathChance, type DamageRange, type Hazard } from './danger.ts'
import type { ActionRule } from './effects.ts'
import { raiseDanger } from './improvise.ts'
import { tideDamage } from './tide.ts'
import { TIERS, type Danger, type GameState, type Intent, type Tier, type WorldDef } from './types.ts'

export interface Assessment {
  chance: number
  /** From the computed odds. Rewards and experience follow this. */
  danger: Danger
  /** What the player is shown: one tier higher for an improvised action. */
  label: Danger
  /** The exact chance from 0 to 1 that this turn kills, for the harness to check. */
  dying: number
}

/** `as` and `rule` carry the effects; `intent` is what was asked and sets the chance. */
export function assess(
  state: GameState,
  world: WorldDef,
  intent: Intent,
  rule: ActionRule,
  as: Intent = intent,
  /** An authored choice's own damage, on top of any strike. */
  extra: { min: number; max: number } | null = null,
): Assessment {
  const chance = chanceFor(state, world, intent)
  const struck = rule.strike?.(state, world, as) ?? null
  const hazard: Hazard = {}
  const heals: Partial<Record<Tier, number>> = {}
  for (const tier of TIERS) {
    const sources: DamageRange[] = []
    const percent = struck && !struck.spares?.includes(tier) ? damagePercent(tier, struck.percent) : 0
    if (struck && percent > 0) {
      const { threat } = world.enemies[struck.enemy]
      sources.push({ min: ENEMY_DAMAGE_MIN_PER_THREAT * threat, max: ENEMY_DAMAGE_MAX_PER_THREAT * threat, percent })
    }
    if (extra && damagePercent(tier) > 0) sources.push({ ...extra, percent: damagePercent(tier) })
    const gains = rule.gains?.(state, world, as, tier) ?? { heal: 0, tide: 0 }
    const destination = rule.moves?.(tier) ? as.target! : state.scene.locationId
    const tide = tideDamage(state, world, as.action, destination, gains.tide)
    if (tide > 0) sources.push({ min: tide, max: tide, percent: 100 })
    hazard[tier] = sources
    heals[tier] = Math.min(gains.heal, HP_MAX - state.player.hp)
  }
  const danger = dangerFor(state.player.hp, chance, hazard, heals)
  const dying = deathChance(state.player.hp, chance, hazard, heals)
  return { chance, danger, label: intent.action === 'improvise' ? raiseDanger(danger) : danger, dying }
}
