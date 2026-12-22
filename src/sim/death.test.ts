import { describe, expect, it } from 'vitest'
import { TEST_WORLD } from './fixtures.ts'
import { act, factKinds, gameAt, intent } from './testing.ts'
import type { Fact, GameState } from './types.ts'

const attackWraith = intent('attack', { target: 'wraith' })

/** Low enough that a failed attack on the wraith, which deals at least 20, always kills. */
const doomed = (items: string[]) => (state: GameState): void => {
  state.player.stats = { might: 1, agility: 1, wits: 1, presence: 1 }
  state.player.hp = 20
  state.player.items = [...items]
  state.dive = { doorId: 'lowDoor', tide: 16, overdue: 0 }
}

const reward = (facts: Fact[]): (string | null)[] =>
  facts.flatMap((fact) => (fact.kind === 'cheatedDeath' ? [fact.reward] : []))

describe('death', () => {
  const carried = ['prybar', 'salve', 'harbourKey', 'tideGlass', 'pearl', 'salve']

  it('restores 50 HP, drops half the ordinary items, keeps story items and scars', () => {
    const { state, facts } = act(gameAt('cave', doomed(carried)), attackWraith, 'failure')
    expect(factKinds(facts)).toEqual(['damage', 'died', 'itemLost', 'itemLost', 'returned', 'status'])
    expect(state.player.hp).toBe(50)
    expect(state.player.status).toEqual([{ id: 'scarred', turns: 5 }])
    expect(state.scene.locationId).toBe('quay')
    expect(state.dive).toBeNull()
    expect(state.player.items).toHaveLength(4)
    expect(state.player.items).toContain('harbourKey')
    expect(state.dropped).toHaveLength(1)
    expect(state.dropped[0].locationId).toBe('cave')
    expect([...state.player.items, ...state.dropped[0].items].sort()).toEqual([...carried].sort())
  })

  it('drops nothing when only one ordinary item is carried', () => {
    const { state } = act(gameAt('cave', doomed(['prybar', 'harbourKey'])), attackWraith, 'failure')
    expect(state.player.items).toEqual(['prybar', 'harbourKey'])
    expect(state.dropped).toEqual([])
  })

  it('never drops a story item', () => {
    for (let salt = 0; salt < 50; salt += 1) {
      const start = gameAt('cave', doomed(carried))
      start.rng.loot.a = salt
      expect(act(start, attackWraith, 'failure').state.player.items).toContain('harbourKey')
    }
  })

  it('wears the scar off after five turns', () => {
    let state = act(gameAt('cave', doomed([])), attackWraith, 'failure').state
    for (let turn = 1; turn <= 5; turn += 1) {
      expect(state.player.status).toHaveLength(1)
      state = act(state, intent('rest'), 'success').state
    }
    expect(state.player.status).toEqual([])
  })

  it('lets the dropped items be picked up again', () => {
    let state = act(gameAt('cave', doomed(['salve', 'pearl'])), attackWraith, 'failure').state
    const [item] = state.dropped[0].items
    state = act(state, intent('sneak', { target: 'cave' }), 'success').state
    state = act(state, intent('take', { target: item }), 'success').state
    expect(state.player.items.sort()).toEqual(['pearl', 'salve'])
    expect(state.dropped).toEqual([])
  })
})

describe('cheating death', () => {
  const desperate = (hp: number) => (state: GameState): void => {
    doomed([])(state)
    state.player.hp = hp
  }

  it('always pays a mythic reward for a catastrophic action, once per scene', () => {
    const first = act(gameAt('cave', desperate(10)), attackWraith, 'success')
    expect(first.turn.danger).toBe('catastrophic')
    expect(reward(first.facts)).toEqual(['stormGlass'])
    expect(first.state.player.items).toContain('stormGlass')

    const second = act(first.state, attackWraith, 'success')
    expect(second.turn.danger).toBe('catastrophic')
    expect(reward(second.facts)).toEqual([null])
    expect(second.state.player.items.filter((item) => item === 'stormGlass')).toHaveLength(1)
  })

  it('pays again after leaving and coming back', () => {
    let state = act(gameAt('cave', desperate(10)), attackWraith, 'success').state
    state = act(state, intent('flee', { target: 'quay' }), 'success').state
    state = act(state, intent('go', { target: 'cave' }), 'success').state
    expect(reward(act(state, attackWraith, 'success').facts)).toEqual(['stormGlass'])
  })

  it('pays a modest reward for a lethal action about half the time', () => {
    let paid = 0
    for (let salt = 0; salt < 200; salt += 1) {
      const start = gameAt('cave', desperate(30))
      start.rng.loot.a = salt
      const { turn, facts } = act(start, attackWraith, 'success')
      expect(turn.danger).toBe('lethal')
      if (reward(facts)[0] === 'pearl') paid += 1
    }
    expect(paid).toBeGreaterThan(75)
    expect(paid).toBeLessThan(125)
  })

  it('pays nothing for a safe action', () => {
    expect(reward(act(gameAt('quay'), intent('rest'), 'success').facts)).toEqual([])
  })

  it('uses the items of the world', () => {
    expect(TEST_WORLD.survivalRewards.mythic).toEqual(['stormGlass'])
  })
})
