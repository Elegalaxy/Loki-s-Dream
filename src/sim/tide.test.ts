import { describe, expect, it } from 'vitest'
import { TEST_WORLD } from './fixtures.ts'
import { itemsAt, openExits } from './place.ts'
import { act, gameAt, intent } from './testing.ts'
import { closeDoor } from './tide.ts'
import type { GameState } from './types.ts'

const clearCave = (state: GameState): void => {
  state.flags['down:cave:crab'] = 1
  state.flags['down:cave:wraith'] = 1
}

describe('the tide', () => {
  it('starts on arrival, spends one per action and two for a rest, and ends on leaving', () => {
    let state = gameAt('quay', clearCave)
    state = act(state, intent('go', { target: 'cave' }), 'success').state
    expect(state.dive).toEqual({ doorId: 'lowDoor', tide: 16, overdue: 0 })
    state = act(state, intent('rest'), 'success').state
    expect(state.dive!.tide).toBe(14)
    state = act(state, intent('go', { target: 'quay' }), 'success').state
    expect(state.dive).toBeNull()
  })

  it('kills a player who only rests on the fourteenth rest', () => {
    let state = gameAt('quay', clearCave)
    state = act(state, intent('go', { target: 'cave' }), 'success').state
    const hp: number[] = []
    let rests = 0
    while (state.scene.locationId === 'cave') {
      state = act(state, intent('rest'), 'success').state
      hp.push(state.player.hp)
      rests += 1
    }
    // Eight rests spend the budget of 16. After that each heals 15 and takes 10, 20, 30 and so on.
    expect(rests).toBe(14)
    expect(hp.slice(7)).toEqual([100, 90, 80, 65, 40, 5, 50])
  })

  it('counts a rest that costs more than is left as out of time', () => {
    const state = gameAt('cave', (s) => {
      clearCave(s)
      s.dive = { doorId: 'lowDoor', tide: 1, overdue: 0 }
    })
    const after = act(state, intent('rest'), 'success').state
    expect(after.dive).toEqual({ doorId: 'lowDoor', tide: 0, overdue: 1 })
  })

  it('labels an action the water can kill on', () => {
    const state = gameAt('cave', (s) => {
      clearCave(s)
      s.player.hp = 5
      s.dive = { doorId: 'lowDoor', tide: 0, overdue: 0 }
    })
    expect(act(structuredClone(state), intent('go', { target: 'quay' }), 'success').turn.danger).toBe('normal')
    expect(act(state, intent('investigate', { target: 'cave' }) , 'success', {
      ...TEST_WORLD,
      locations: { ...TEST_WORLD.locations, cave: { ...TEST_WORLD.locations.cave, clues: ['wetRope'] } },
    }).turn.danger).toBe('catastrophic')
  })
})

describe('closing a door', () => {
  it('loses what was dropped inside and bars the way in, not the way out', () => {
    const state = gameAt('quay', (s) => {
      s.dropped = [
        { locationId: 'cave', items: ['salve'] },
        { locationId: 'shed', items: ['prybar'] },
      ]
    })
    expect(itemsAt(state, TEST_WORLD, 'cave')).toEqual(['salve'])
    closeDoor(state, TEST_WORLD, 'lowDoor')
    expect(itemsAt(state, TEST_WORLD, 'cave')).toEqual([])
    expect(state.dropped).toEqual([{ locationId: 'shed', items: ['prybar'] }])
    expect(openExits(state, TEST_WORLD, 'quay')).toEqual(['shed'])
    expect(openExits(state, TEST_WORLD, 'cave')).toEqual(['quay'])
  })
})
