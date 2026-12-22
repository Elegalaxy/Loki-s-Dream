import { describe, expect, it } from 'vitest'
import { chanceFor, harder, rollCheck, tierFor } from './checks.ts'
import { TEST_STATS, TEST_WORLD } from './fixtures.ts'
import { createGame } from './game.ts'
import { alarmFlag } from './place.ts'
import { TIERS, type GameState, type Intent, type Tier } from './types.ts'

function game(): GameState {
  const made = createGame(TEST_WORLD, 'checks', TEST_STATS)
  if (!made.ok) throw new Error(made.reason)
  return made.state
}

const intent = (action: Intent['action'], patch: Partial<Intent> = {}): Intent => ({
  action,
  target: null,
  item: null,
  ...patch,
})

function counts(chance: number): Record<Tier, number> {
  const result = Object.fromEntries(TIERS.map((tier) => [tier, 0])) as Record<Tier, number>
  for (let roll = 1; roll <= 100; roll += 1) result[tierFor(roll, chance)] += 1
  return result
}

describe('tierFor', () => {
  it.each([
    [5, { critSuccess: 0, success: 5, partial: 15, failure: 71, critFailure: 9 }],
    [66, { critSuccess: 6, success: 60, partial: 15, failure: 16, critFailure: 3 }],
    [95, { critSuccess: 9, success: 86, partial: 3, failure: 0, critFailure: 2 }],
  ])('splits the 100 rolls for chance %i', (chance, expected) => {
    expect(counts(chance)).toEqual(expected)
  })

  it('always accounts for all 100 rolls', () => {
    for (let chance = 5; chance <= 95; chance += 1) {
      expect(Object.values(counts(chance)).reduce((a, b) => a + b)).toBe(100)
    }
  })

  it('rollCheck returns the tier of its roll', () => {
    const state = game()
    for (let i = 0; i < 50; i += 1) {
      const { roll, tier } = rollCheck(state.rng.check, 66)
      expect(tier).toBe(tierFor(roll, 66))
    }
  })
})

describe('chanceFor', () => {
  it('adds the stat, then item, skill and difficulty', () => {
    const state = game()
    // Presence 1, normal difficulty.
    expect(chanceFor(state, TEST_WORLD, intent('talk'))).toBe(58)
    // Might 2, plus the pry bar.
    expect(chanceFor(state, TEST_WORLD, intent('attack'))).toBe(76)
    // Wits 3, easy.
    expect(chanceFor(state, TEST_WORLD, intent('rest'))).toBe(89)
    state.player.skills = ['keenEye']
    expect(chanceFor(state, TEST_WORLD, intent('investigate'))).toBe(84)
  })

  it('applies statuses and alarm, and clamps', () => {
    const state = game()
    state.player.status = [{ id: 'scarred', turns: 5 }]
    expect(chanceFor(state, TEST_WORLD, intent('talk'))).toBe(48)
    state.flags[alarmFlag('quay')] = 1
    expect(chanceFor(state, TEST_WORLD, intent('talk'))).toBe(33)
    state.player.stats.wits = 40
    expect(chanceFor(state, TEST_WORLD, intent('investigate'))).toBe(95)
    state.player.stats.presence = -40
    expect(chanceFor(state, TEST_WORLD, intent('talk'))).toBe(5)
  })

  it('takes an improvised stat from the approach, one step harder', () => {
    const state = game()
    expect(chanceFor(state, TEST_WORLD, intent('improvise', { approach: 'social' }))).toBe(43)
    expect(chanceFor(state, TEST_WORLD, intent('improvise', { approach: 'cunning' }))).toBe(59)
    expect(harder('extreme', 1)).toBe('beyond')
    expect(harder('beyond', 2)).toBe('beyond')
  })
})
