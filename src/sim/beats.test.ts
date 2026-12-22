import { describe, expect, it } from 'vitest'
import { applyCommand } from './commands.ts'
import { TEST_WORLD } from './fixtures.ts'
import { openExits } from './place.ts'
import { buildScene } from './scene.ts'
import { act, gameAt, intent } from './testing.ts'
import type { GameState, WorldDef } from './types.ts'

const fired = (state: GameState): string[] =>
  state.log.flatMap((turn) => turn.facts.flatMap((fact) => (fact.kind === 'beat' ? [fact.beat] : [])))

/** A world whose triggers can never be met, so only the fallback can fire a beat. */
const stalled: WorldDef = {
  ...TEST_WORLD,
  beats: TEST_WORLD.beats.map((beat) => ({ ...beat, trigger: { locationId: null, flag: 'never' } })),
}

const rest = (state: GameState, world: WorldDef = stalled): GameState => act(state, intent('rest'), 'success', world).state

describe('beats', () => {
  it('reach a player who only rests, once each and in order', () => {
    let state = gameAt('quay', () => {}, stalled)
    const at: number[] = []
    for (let turn = 1; turn <= 60; turn += 1) {
      const before = state.beat.index
      state = rest(state)
      if (state.beat.index > before) at.push(turn)
    }
    expect(fired(state)).toEqual(['crewLost', 'theDebt', 'theDoor'])
    expect(at).toEqual([10, 20, 30])
    expect(state.phase).toBe('play')
  })

  it('that waits is never brought by the turn budget', () => {
    const waiting: WorldDef = {
      ...stalled,
      beats: stalled.beats.map((beat, i) => (i === 0 ? { ...beat, waits: true } : beat)),
    }
    let state = gameAt('quay', () => {}, waiting)
    for (let turn = 0; turn < 30; turn += 1) state = rest(state, waiting)
    expect(fired(state)).toEqual([])
  })

  it('fire on progress, setting their flags, one a turn', () => {
    let state = gameAt('quay')
    state = act(state, intent('go', { target: 'cave' }), 'success').state
    expect(fired(state)).toEqual(['crewLost'])
    expect(state.flags['crew:lost']).toBe(1)
    expect(state.player.xp).toBe(60)
  })

  it('close their door', () => {
    const state = gameAt('quay', (s) => {
      s.beat.index = 2
      s.flags['debt:paid'] = 1
    })
    const after = act(state, intent('rest'), 'success').state
    expect(fired(after)).toEqual(['theDoor'])
    expect(openExits(after, TEST_WORLD, 'quay')).toEqual(['shed'])
  })

  it('do not count turns spent below toward the fallback', () => {
    let state = gameAt('quay', (s) => {
      s.flags['down:cave:crab'] = 1
      s.flags['down:cave:wraith'] = 1
    }, stalled)
    state = act(state, intent('go', { target: 'cave' }), 'success', stalled).state
    for (let turn = 0; turn < 8; turn += 1) state = rest(state)
    expect(fired(state)).toEqual([])
  })

  it('are not blocked by dying inside one', () => {
    // Die in the cave right after the first beat: the next one still comes.
    let state = gameAt('quay')
    state = act(state, intent('go', { target: 'cave' }), 'success').state
    state.player.hp = 5
    state = act(state, intent('attack', { target: 'wraith' }), 'failure').state
    expect(state.scene.locationId).toBe('quay')
    expect(fired(state)).toEqual(['crewLost', 'theDebt'])
    expect(state.scene.options.map((option) => option.id)).toContain('a:tellKeeper')
  })
})

describe('an open decision', () => {
  const ids = (state: GameState, world: WorldDef = TEST_WORLD): string[] => {
    buildScene(state, world, state.scene.locationId)
    return state.scene.options.map((option) => option.id)
  }

  it('stays on offer after later beats, and after leaving and coming back', () => {
    // No endings here: one with the same archetype would rightly take its place.
    const world: WorldDef = { ...TEST_WORLD, options: TEST_WORLD.options.filter((option) => option.ending === null) }
    const state = gameAt('quay', (s) => { s.beat.index = 3 }, world)
    for (let i = 0; i < 40; i += 1) expect(ids(state, world)).toContain('a:tellKeeper')
    buildScene(state, world, 'shed')
    buildScene(state, world, 'quay')
    expect(state.scene.options.map((option) => option.id)).toContain('a:tellKeeper')
  })

  it('is not offered before its beat', () => {
    expect(ids(gameAt('quay', (s) => { s.beat.index = 1 }))).not.toContain('a:tellKeeper')
  })

  it('goes once an alternative to it is taken', () => {
    const world: WorldDef = {
      ...TEST_WORLD,
      options: TEST_WORLD.options.map((option) =>
        option.id === 'tellKeeper' ? { ...option, excludes: ['debt:fled'] } : option),
    }
    const state = gameAt('quay', (s) => { s.beat.index = 2 }, world)
    expect(ids(state, world)).toContain('a:tellKeeper')
    state.flags['debt:fled'] = 1
    expect(ids(state, world)).not.toContain('a:tellKeeper')
  })

  it('never crowds out an ending', () => {
    // The open decision shares an archetype with one of the three endings.
    const state = gameAt('quay', (s) => { s.beat.index = 3 })
    for (let i = 0; i < 100; i += 1) {
      expect(ids(state)).toEqual(expect.arrayContaining(['a:closeDoor', 'a:openDoor', 'a:claimDoor']))
    }
  })
})

describe('decisions and endings', () => {
  const choose = (state: GameState, id: string): GameState => {
    for (let i = 0; i < 100 && !state.scene.options.some((option) => option.id === id); i += 1) {
      buildScene(state, TEST_WORLD, state.scene.locationId)
    }
    for (let salt = 0; salt < 200; salt += 1) {
      const start = structuredClone(state)
      start.rng.check.a = salt
      const applied = applyCommand(start, TEST_WORLD, { type: 'choose', optionId: id })
      if (applied.result.ok && applied.result.turn && applied.result.turn.facts.some((f) => f.kind === 'decided' || f.kind === 'ending')) {
        return applied.state
      }
    }
    throw new Error(`${id} never came off`)
  }

  it('record a decision once, only when the choice succeeds', () => {
    const state = gameAt('quay', (s) => { s.beat.index = 2 })
    const failed = structuredClone(state)
    failed.scene.options = state.scene.options.filter((option) => option.id === 'a:tellKeeper')
    for (let salt = 0; salt < 50; salt += 1) {
      const start = structuredClone(failed)
      start.rng.check.a = salt
      const { state: after, result } = applyCommand(start, TEST_WORLD, { type: 'choose', optionId: 'a:tellKeeper' })
      if (!result.ok || !result.turn) throw new Error('refused')
      const came = result.turn.tier !== 'failure' && result.turn.tier !== 'critFailure'
      expect(after.flags['debt:paid'] === 1).toBe(came)
    }
    const decided = choose(state, 'a:tellKeeper')
    buildScene(decided, TEST_WORLD, 'quay')
    expect(decided.scene.options.map((option) => option.id)).not.toContain('a:tellKeeper')
  })

  it.each([
    ['a:closeDoor', 'closed'],
    ['a:openDoor', 'open'],
    ['a:claimDoor', 'claimed'],
  ])('ends the story by %s', (id, ending) => {
    const state = gameAt('quay', (s) => { s.beat.index = 3 })
    const ended = choose(state, id)
    expect(ended.phase).toBe('ended')
    expect(ended.ending).toBe(ending)
    expect(ended.scene.options).toEqual([])
  })

  it('accepts no command after an ending, only a new game', () => {
    const ended = choose(gameAt('quay', (s) => { s.beat.index = 3 }), 'a:closeDoor')
    ended.player.points = 1
    ended.player.skillPicks = 1
    for (const command of [
      { type: 'choose', optionId: 'a:closeDoor' },
      { type: 'intent', intent: intent('rest'), confirmed: true },
      { type: 'spendPoint', stat: 'might' },
      { type: 'learnSkill', skill: 'keenEye' },
    ]) {
      const { state, result } = applyCommand(ended, TEST_WORLD, command)
      expect(result.ok).toBe(false)
      expect(state).toBe(ended)
    }
    expect(gameAt('quay').phase).toBe('play')
  })
})
