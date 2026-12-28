// Fighting (design section 8 and plan section 2.5). One enemy strikes per turn:
// the target of an attack, otherwise the strongest one present (also on a failed
// sneak, see actions.ts). A clean success
// takes nothing back, so damage follows the outcome tier.
//
// attack  deals hits; a partial or worse gets struck.
// defend  takes half damage and gives the bonus to the next action, at any tier.
// flee    a success leaves; a partial leaves but is struck; a failure stays.

import {
  ATTACK_HITS,
  BRACED_TURNS,
  DEFEND_DAMAGE_PERCENT,
  ENEMY_DAMAGE_MAX_PER_THREAT,
  ENEMY_DAMAGE_MIN_PER_THREAT,
  ENEMY_DAMAGE_PERCENT,
} from './constants.ts'
import { scaledDamage } from './danger.ts'
import { addStatus, harm, move, succeeded, type ActionRule } from './effects.ts'
import { downFlag, enemiesAt, hurtFlag, openExits } from './place.ts'
import { nextInt } from './rng.ts'
import type { Fact, GameState, Intent, Tier, WorldDef } from './types.ts'

const enemiesHere = (state: GameState, world: WorldDef) => enemiesAt(state, world, state.scene.locationId)

export const NO_OPEN_WAY = 'there is no open way there'

export function exitProblem(state: GameState, world: WorldDef, intent: Intent): string | null {
  const exits = openExits(state, world, state.scene.locationId)
  return intent.target !== null && exits.includes(intent.target) ? null : NO_OPEN_WAY
}

/** The enemy with the highest threat, the first listed on a tie. */
export function strongest(state: GameState, world: WorldDef): string | null {
  let best: string | null = null
  for (const { id } of enemiesHere(state, world)) {
    if (best === null || world.enemies[id].threat > world.enemies[best].threat) best = id
  }
  return best
}

/** Percent of a damage roll taken at this tier, for an enemy or an authored hazard. */
export function damagePercent(tier: Tier, scale = 100): number {
  if (tier === 'critSuccess' || tier === 'success') return 0
  return (ENEMY_DAMAGE_PERCENT[tier] * scale) / 100
}

export function strike(draft: GameState, world: WorldDef, enemy: string, tier: Tier, scale: number): Fact[] {
  const percent = damagePercent(tier, scale)
  if (percent === 0) return []
  const { threat } = world.enemies[enemy]
  const rolled = nextInt(draft.rng.damage, ENEMY_DAMAGE_MIN_PER_THREAT * threat, ENEMY_DAMAGE_MAX_PER_THREAT * threat)
  return harm(draft, scaledDamage(rolled, percent))
}

/** An authored choice's own damage, rolled and scaled by tier. */
export function hazardStrike(draft: GameState, damage: { min: number; max: number }, tier: Tier): Fact[] {
  const percent = damagePercent(tier)
  return percent === 0 ? [] : harm(draft, scaledDamage(nextInt(draft.rng.damage, damage.min, damage.max), percent))
}

function hit(draft: GameState, world: WorldDef, enemy: string, hits: number): Fact[] {
  if (hits === 0) return []
  const here = draft.scene.locationId
  const flag = hurtFlag(here, enemy)
  // A wound saved under a tougher enemy still leaves it one hit to take.
  const before = Math.min(draft.flags[flag] ?? 0, world.enemies[enemy].toughness - 1)
  const taken = Math.min(before + hits, world.enemies[enemy].toughness)
  const facts: Fact[] = [{ kind: 'enemyHit', enemy, hits: taken - before }]
  if (taken >= world.enemies[enemy].toughness) {
    delete draft.flags[flag]
    draft.flags[downFlag(here, enemy)] = 1
    facts.push({ kind: 'enemyDown', enemy })
  } else {
    draft.flags[flag] = taken
  }
  return facts
}

export const attack: ActionRule = {
  problem(state, world, intent) {
    return enemiesHere(state, world).some((enemy) => enemy.id === intent.target) ? null : 'there is no such enemy here'
  },
  strike: (_state, _world, intent) => ({ enemy: intent.target!, percent: 100 }),
  apply(draft, world, intent, tier) {
    const enemy = intent.target!
    return [...hit(draft, world, enemy, ATTACK_HITS[tier]), ...strike(draft, world, enemy, tier, 100)]
  },
}

export const defend: ActionRule = {
  problem(state, world, intent) {
    const enemies = enemiesHere(state, world)
    if (enemies.length === 0) return 'there is nothing to defend against'
    return intent.target === null || enemies.some((enemy) => enemy.id === intent.target)
      ? null
      : 'there is no such enemy here'
  },
  strike: (state, world) => ({ enemy: strongest(state, world)!, percent: DEFEND_DAMAGE_PERCENT }),
  apply(draft, world, _intent, tier) {
    const facts = strike(draft, world, strongest(draft, world)!, tier, DEFEND_DAMAGE_PERCENT)
    facts.push(...addStatus(draft, 'braced', BRACED_TURNS))
    return facts
  },
}

export const flee: ActionRule = {
  moves: succeeded,
  problem(state, world, intent) {
    if (enemiesHere(state, world).length === 0) return 'there is nothing to flee from'
    return exitProblem(state, world, intent)
  },
  strike: (state, world) => ({ enemy: strongest(state, world)!, percent: 100 }),
  apply(draft, world, intent, tier) {
    // The blow lands on the way out: whoever it kills falls here, not beyond the exit.
    const facts = strike(draft, world, strongest(draft, world)!, tier, 100)
    if (succeeded(tier) && draft.player.hp > 0) facts.push(...move(draft, intent.target!))
    return facts
  },
}
