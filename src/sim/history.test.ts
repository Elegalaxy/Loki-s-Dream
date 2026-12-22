import { describe, expect, it } from 'vitest'
import { TEST_WORLD } from './fixtures.ts'
import { buildSummary, wordCount } from './history.ts'
import { gameAt, intent } from './testing.ts'
import type { Fact } from './types.ts'

const turnOf = (turn: number, facts: Fact[]) => ({
  turn, intent: intent('rest'), tier: null, roll: null, chance: null, danger: 'normal' as const, facts,
})

describe('the summary', () => {
  it('is empty at the start', () => {
    expect(buildSummary(gameAt('quay'), TEST_WORLD)).toBe('')
  })

  it('keeps every completed beat within 300 words after 300 turns', () => {
    const state = gameAt('quay', (s) => {
      s.beat.index = TEST_WORLD.beats.length
      s.attitudes.keeper = 2
      s.log = Array.from({ length: 300 }, (_, i) =>
        turnOf(i + 1, [{ kind: 'enemyDown', enemy: 'crab' }, { kind: 'died' }, { kind: 'returned', at: 'quay' }]))
      s.log[0].facts.unshift({ kind: 'beat', beat: TEST_WORLD.beats[0].id })
    })
    const summary = buildSummary(state, TEST_WORLD)
    expect(wordCount(summary)).toBeLessThanOrEqual(300)
    for (const beat of TEST_WORLD.beats) expect(summary).toContain(beat.name)
    expect(summary).toContain('Keeper is now friendly to you.')
  })

  it('tells what is kept in the order it happened, and drops the least important first', () => {
    const relics = Array.from({ length: 120 }, (_, i) => `relic${i}`)
    const world = {
      ...TEST_WORLD,
      items: {
        ...TEST_WORLD.items,
        ...Object.fromEntries(relics.map((id) => [id, { ...TEST_WORLD.items.salve, id, name: id, story: true }])),
      },
    }
    const state = gameAt('quay', (s) => {
      s.log = [
        turnOf(1, [{ kind: 'moved', to: 'cave' }, { kind: 'enemyDown', enemy: 'crab' }]),
        turnOf(2, [{ kind: 'died' }, { kind: 'returned', at: 'quay' }]),
        ...relics.map((item, i) => turnOf(i + 3, [{ kind: 'itemGained', item }])),
      ]
    })
    const summary = buildSummary(state, world)
    expect(summary.startsWith('You died at the Cave')).toBe(true)
    expect(summary).not.toContain('silt crab')
    expect(summary.indexOf('relic110')).toBeLessThan(summary.indexOf('relic119'))
    expect(wordCount(summary)).toBeLessThanOrEqual(300)
  })
})
