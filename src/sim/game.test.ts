import { describe, expect, it } from 'vitest'
import { TEST_STATS, TEST_WORLD } from './fixtures.ts'
import { createGame } from './game.ts'
import { stateHash } from './hash.ts'
import { nextInt } from './rng.ts'
import { RNG_STREAM_NAMES, type GameState, type Stat } from './types.ts'

function game(seed: string, stats: Record<Stat, number> = TEST_STATS): GameState {
  const made = createGame(TEST_WORLD, seed, stats)
  if (!made.ok) throw new Error(made.reason)
  return made.state
}

describe('createGame', () => {
  it('gives the same hash for the same seed and another for a different seed', () => {
    expect(stateHash(game('tide-1'))).toBe(stateHash(game('tide-1')))
    expect(stateHash(game('tide-1'))).not.toBe(stateHash(game('tide-2')))
  })

  it('does not depend on the key order of the stat spend', () => {
    const reordered = { presence: 1, wits: 3, agility: 2, might: 2 }
    expect(stateHash(game('s', reordered))).toBe(stateHash(game('s')))
  })

  it('starts in the start location with full HP and the starting items', () => {
    const state = game('s')
    expect(state.player.hp).toBe(100)
    expect(state.player.items).toEqual(['prybar'])
    expect(state.attitudes).toEqual({ keeper: 0, rival: -1 })
    expect(state.scene).toMatchObject({ locationId: 'quay', mood: 'quiet', items: ['salve'], exits: ['shed', 'cave'] })
  })

  it.each([
    ['too high', { might: 4, agility: 2, wits: 1, presence: 1 }],
    ['below the base', { might: 3, agility: 3, wits: 2, presence: 0 }],
    ['too few points', { might: 2, agility: 2, wits: 2, presence: 1 }],
    ['too many points', { might: 3, agility: 3, wits: 2, presence: 1 }],
    ['not whole', { might: 2.5, agility: 1.5, wits: 3, presence: 1 }],
    ['not a number', { might: '3', agility: 3, wits: 1, presence: 1 }],
    ['missing a stat', { might: 3, agility: 3, wits: 2 }],
    ['an extra stat', { ...TEST_STATS, luck: 1 }],
    ['nothing', null],
  ])('rejects a stat spend that is %s', (_name, stats) => {
    const made = createGame(TEST_WORLD, 's', stats as unknown as Record<Stat, number>)
    expect(made.ok).toBe(false)
  })

  it('rejects an empty seed', () => {
    expect(createGame(TEST_WORLD, '', TEST_STATS).ok).toBe(false)
  })
})

describe('random streams', () => {
  it('drawing from one stream does not move the others', () => {
    for (const drawn of RNG_STREAM_NAMES) {
      const state = game('streams')
      const before = structuredClone(state.rng)
      for (let i = 0; i < 25; i += 1) nextInt(state.rng[drawn], 1, 100)
      expect(state.rng[drawn]).not.toEqual(before[drawn])
      for (const other of RNG_STREAM_NAMES) {
        if (other !== drawn) expect(state.rng[other]).toEqual(before[other])
      }
    }
  })
})
