import { describe, expect, it } from 'vitest'
import { rollCheck } from './checks.ts'
import { dangerFor, deathChance, enemyHazard, NO_HAZARD, scaledDamage, worstDamage, type Hazard } from './danger.ts'
import { createRng, nextInt } from './rng.ts'

function simulate(hp: number, chance: number, hazard: Hazard, runs: number): number {
  const rng = createRng(`danger:${hp}:${chance}`)
  let deaths = 0
  for (let i = 0; i < runs; i += 1) {
    const { tier } = rollCheck(rng.check, chance)
    let total = 0
    for (const range of hazard[tier] ?? []) {
      total += scaledDamage(nextInt(rng.damage, range.min, range.max), range.percent)
    }
    if (total >= hp) deaths += 1
  }
  return deaths / runs
}

describe('deathChance', () => {
  const two: Hazard = {
    failure: [...enemyHazard(3).failure!, ...enemyHazard(2).failure!],
    critFailure: [...enemyHazard(3).critFailure!, ...enemyHazard(2).critFailure!],
  }

  it.each([
    [25, 66, enemyHazard(5)],
    [20, 40, enemyHazard(4)],
    [8, 80, enemyHazard(2)],
    [35, 30, two],
  ])('matches 20,000 seeded rolls at %i HP and chance %i', (hp, chance, hazard) => {
    const exact = deathChance(hp, chance, hazard)
    expect(exact).toBeGreaterThan(0)
    expect(Math.abs(simulate(hp, chance, hazard, 20_000) - exact)).toBeLessThan(0.01)
  })

  it('is zero at full HP against any one enemy', () => {
    for (let threat = 1; threat <= 5; threat += 1) {
      expect(deathChance(100, 5, enemyHazard(threat))).toBe(0)
    }
  })
})

describe('dangerFor', () => {
  const certain = (damage: number): Hazard => ({ failure: [{ min: damage, max: damage, percent: 100 }] })

  it('maps the death chance and worst damage to a tier', () => {
    expect(dangerFor(100, 66, NO_HAZARD)).toBe('normal')
    expect(dangerFor(100, 66, certain(24))).toBe('normal')
    expect(dangerFor(100, 66, certain(25))).toBe('risky')
    // Chance 80 leaves 3 failing rolls: a death chance below 5%.
    expect(deathChance(10, 80, certain(10))).toBeCloseTo(0.03)
    expect(dangerFor(10, 80, certain(10))).toBe('risky')
    expect(dangerFor(25, 66, enemyHazard(5))).toBe('lethal')
    expect(dangerFor(1, 5, enemyHazard(5))).toBe('catastrophic')
  })

  it('is lethal at exactly 5% and catastrophic at exactly 40%', () => {
    // Failing rolls are those above chance + 15, less the critical failures.
    expect(deathChance(10, 77, certain(10))).toBeCloseTo(0.06)
    expect(deathChance(10, 78, certain(10))).toBeCloseTo(0.05)
    expect(dangerFor(10, 78, certain(10))).toBe('lethal')
    expect(deathChance(10, 36, certain(10))).toBeCloseTo(0.43)
    const all: Hazard = { critFailure: certain(10).failure, failure: certain(10).failure }
    expect(deathChance(10, 45, all)).toBeCloseTo(0.4)
    expect(dangerFor(10, 45, all)).toBe('catastrophic')
  })

  it('ignores tiers that cannot be rolled', () => {
    expect(worstDamage(95, certain(90))).toBe(0)
  })

  it('draws no random numbers', () => {
    const rng = createRng('quiet')
    const before = structuredClone(rng)
    dangerFor(20, 40, enemyHazard(5))
    expect(rng).toEqual(before)
  })
})
