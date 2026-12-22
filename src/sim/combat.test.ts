import { describe, expect, it } from 'vitest'
import { chanceFor } from './checks.ts'
import { TEST_WORLD } from './fixtures.ts'
import { act, factKinds, gameAt, intent } from './testing.ts'
import { TIERS, type Fact, type GameState, type WorldDef } from './types.ts'

const weak = (patch: (state: GameState) => void = () => {}): GameState =>
  gameAt('cave', (state) => {
    state.player.stats = { might: 1, agility: 1, wits: 1, presence: 1 }
    state.player.items = []
    state.dive = { doorId: 'lowDoor', tide: 16, overdue: 0 }
    patch(state)
  })

const damage = (facts: Fact[]): number =>
  facts.reduce((sum, fact) => sum + (fact.kind === 'damage' ? fact.amount : 0), 0)

const attackWraith = intent('attack', { target: 'wraith' })
const flee = intent('flee', { target: 'quay' })

describe('attack', () => {
  it('deals hits and takes damage by tier', () => {
    const results = TIERS.map((tier) => act(weak(), attackWraith, tier))
    expect(results.map(({ state }) => state.scene.enemies.find((enemy) => enemy.id === 'wraith')!.hits))
      .toEqual([1, 2, 2, 3, 3])
    // Threat 5 rolls 20 to 40: half on a partial, one and a half on a critical failure.
    const bounds = [[0, 0], [0, 0], [10, 20], [20, 40], [30, 60]]
    results.forEach(({ facts }, index) => {
      expect(damage(facts)).toBeGreaterThanOrEqual(bounds[index][0])
      expect(damage(facts)).toBeLessThanOrEqual(bounds[index][1])
    })
  })

  it('carries hits over to later turns until the enemy goes down', () => {
    let state = weak()
    for (const tier of ['success', 'partial'] as const) state = act(state, attackWraith, tier).state
    expect(state.scene.enemies).toContainEqual({ id: 'wraith', hits: 1 })
    const last = act(state, attackWraith, 'success')
    expect(factKinds(last.facts)).toContain('enemyDown')
    expect(last.state.scene.enemies.map((enemy) => enemy.id)).toEqual(['crab'])
  })

  it('counts only the hits that were left', () => {
    const { facts } = act(weak(), intent('attack', { target: 'crab' }), 'critSuccess')
    expect(facts).toContainEqual({ kind: 'enemyHit', enemy: 'crab', hits: 1 })
    expect(facts).toContainEqual({ kind: 'enemyDown', enemy: 'crab' })
  })
})

describe('defend', () => {
  it('halves the damage and braces the next action for one turn', () => {
    const failed = act(weak(), intent('defend'), 'failure')
    expect(damage(failed.facts)).toBeGreaterThanOrEqual(10)
    expect(damage(failed.facts)).toBeLessThanOrEqual(20)
    expect(failed.state.player.status).toEqual([{ id: 'braced', turns: 1 }])

    const unbraced = structuredClone(failed.state)
    unbraced.player.status = []
    expect(chanceFor(failed.state, TEST_WORLD, attackWraith)).toBe(chanceFor(unbraced, TEST_WORLD, attackWraith) + 10)

    const after = act(failed.state, attackWraith, 'success')
    expect(after.facts).toContainEqual({ kind: 'status', id: 'braced', turns: 0 })
    expect(after.state.player.status).toEqual([])
  })
})

describe('flee', () => {
  it('leaves on a partial or better, ending the dive', () => {
    expect(TIERS.map((tier) => act(weak(), flee, tier).state.scene.locationId))
      .toEqual(['quay', 'quay', 'quay', 'cave', 'cave'])
    expect(act(weak(), flee, 'success').state.dive).toBeNull()
  })

  it('takes a blow on the way out of a partial', () => {
    expect(damage(act(weak(), flee, 'success').facts)).toBe(0)
    expect(damage(act(weak(), flee, 'partial').facts)).toBeGreaterThan(0)
  })
})

describe('the combat actions', () => {
  it.each([
    ['attacking someone not there', weak(), intent('attack', { target: 'rival' })],
    ['defending with no enemy', gameAt('quay'), intent('defend')],
    ['fleeing from nothing', gameAt('quay'), intent('flee', { target: 'shed' })],
    ['fleeing to nowhere', weak(), intent('flee', { target: 'shed' })],
  ])('refuses %s', (_name, state, action) => {
    expect(() => act(state, action, 'success')).toThrow()
  })
})

describe('place difficulty and tide skill', () => {
  it('shifts every check by the location difficulty', () => {
    const hard: WorldDef = structuredClone(TEST_WORLD)
    hard.locations.cave.difficulty = 'hard'
    expect(chanceFor(weak(), hard, attackWraith)).toBe(chanceFor(weak(), TEST_WORLD, attackWraith) - 15)
  })

  it('gives Cold Lungs its bonus on any check once the tide is out', () => {
    const skilled = weak((state) => { state.player.skills = ['coldLungs'] })
    const base = chanceFor(skilled, TEST_WORLD, attackWraith)
    expect(chanceFor(skilled, TEST_WORLD, flee)).toBe(base + 10)
    skilled.dive!.tide = 0
    expect(chanceFor(skilled, TEST_WORLD, attackWraith)).toBe(base + 10)
    expect(chanceFor(skilled, TEST_WORLD, flee)).toBe(base + 10)
  })
})
