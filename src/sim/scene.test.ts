import { describe, expect, it } from 'vitest'
import { applyCommand } from './commands.ts'
import { TEST_WORLD } from './fixtures.ts'
import { stateHash } from './hash.ts'
import { fillLabel, pickLabel } from './labels.ts'
import { createRng, nextInt } from './rng.ts'
import { buildScene } from './scene.ts'
import { gameAt } from './testing.ts'
import type { GameState, Option, WorldDef } from './types.ts'

const archetypes = (options: Option[]): string[] => options.map((option) => option.archetype)

function check(state: GameState): void {
  const { options, mood, enemies } = state.scene
  expect(options.length).toBeGreaterThanOrEqual(3)
  expect(options.length).toBeLessThanOrEqual(mood === 'quiet' ? 5 : 4)
  expect(new Set(archetypes(options)).size).toBe(options.length)
  expect(new Set(options.map((option) => option.id)).size).toBe(options.length)
  if (mood !== 'forced') expect(mood).toBe(enemies.length > 0 ? 'active' : 'quiet')
  if (mood === 'quiet') expect(archetypes(options)).toEqual(expect.arrayContaining(['aggressive', 'cautious']))
  for (const option of options) {
    expect(option.label).not.toMatch(/[{}]|undefined/)
    expect(applyCommand(state, TEST_WORLD, { type: 'choose', optionId: option.id }).result.ok).toBe(true)
  }
}

describe('the scene builder', () => {
  it('offers legal, varied choices in 2,000 random states', () => {
    const rng = createRng('scenes').scene
    const roll = (max: number): number => nextInt(rng, 0, max - 1)
    const maybe = (): boolean => roll(3) === 0
    const moods = new Set<string>()
    const seen = new Set<string>()
    let state = gameAt('quay')

    for (let i = 0; i < 2000; i += 1) {
      const at = ['quay', 'shed', 'cave'][roll(3)]
      state = gameAt(at, (s) => {
        s.player.hp = 1 + roll(100)
        s.player.items = ['prybar', 'salve', 'tideGlass', 'harbourKey'].filter(maybe)
        for (const flag of ['down:cave:crab', 'down:cave:wraith', 'key:turned', 'closed:lowDoor', 'alarm:quay', 'clue:chalkMarks', 'clue:wetRope', 'taken:quay:salve']) {
          if (maybe()) s.flags[flag] = 1
        }
        if (at === 'cave' && !maybe()) s.dive = { doorId: 'lowDoor', tide: roll(4), overdue: roll(5) }
        if (maybe()) s.dropped = [{ locationId: at, items: ['pearl'] }]
        if (maybe()) s.player.status = [{ id: 'scarred', turns: 2 }]
        s.beat.index = roll(4)
        s.rng.scene.a = i
      })
      check(state)
      moods.add(state.scene.mood)
      for (const option of state.scene.options) seen.add(option.archetype)
    }
    expect([...moods].sort()).toEqual(['active', 'forced', 'quiet'])
    expect([...seen].sort()).toEqual(
      ['aggressive', 'cautious', 'creative', 'diplomatic', 'exploratory', 'gambit', 'greedy', 'stealthy', 'strategic'],
    )
    // Every offered choice is also applied, so this builds over 10,000 scenes.
  }, 60_000)

  it('stays legal along a played walk', () => {
    const rng = createRng('walk').scene
    let state = gameAt('quay')
    for (let i = 0; i < 300; i += 1) {
      if (state.phase === 'ended') state = gameAt('quay')
      check(state)
      const { options } = state.scene
      const choice = options[nextInt(rng, 0, options.length - 1)]
      state = applyCommand(state, TEST_WORLD, { type: 'choose', optionId: choice.id }).state
    }
  })

  it('gives the same choices for the same state', () => {
    expect(stateHash(gameAt('quay'))).toBe(stateHash(gameAt('quay')))
  })

  it("puts the beat's own choice first and marks the scene forced", () => {
    const state = gameAt('quay', (s) => { s.beat.index = 2 })
    expect(state.scene.mood).toBe('forced')
    expect(state.scene.options[0]).toMatchObject({ id: 'a:tellKeeper', label: 'Tell the Keeper everything' })
  })

  it('shows no chance for what cannot fail', () => {
    const state = gameAt('quay')
    for (let i = 0; i < 40; i += 1) {
      buildScene(state, TEST_WORLD, 'quay')
      for (const option of state.scene.options) {
        expect(option.chance === null).toBe(option.intent.action === 'go' || option.intent.action === 'rest')
      }
    }
  })
})

describe('an NPC who is only sometimes there', () => {
  const world: WorldDef = {
    ...TEST_WORLD,
    locations: {
      ...TEST_WORLD.locations,
      quay: { ...TEST_WORLD.locations.quay, npcWhen: { keeper: { requires: 'keeper:back', unless: ['keeper:gone'] } } },
    },
  }

  it('can be seen and talked to only while the flags allow it', () => {
    for (const [flags, here] of [[[], false], [['keeper:back'], true], [['keeper:back', 'keeper:gone'], false]] as const) {
      const state = gameAt('quay', (s) => { for (const flag of flags) s.flags[flag] = 1 }, world)
      expect(state.scene.npcs).toEqual(here ? ['keeper'] : [])
      const talk = { action: 'talk', target: 'keeper', item: null, manner: 'ask' }
      expect(applyCommand(state, world, { type: 'intent', intent: talk, confirmed: true }).result.ok).toBe(here)
    }
  })
})

describe('an authored gambit', () => {
  const offered = (hp: number): GameState => {
    const state = gameAt('cave', (s) => { s.player.hp = hp })
    for (let i = 0; i < 100; i += 1) {
      if (state.scene.options.some((option) => option.id === 'a:leapWraith')) return state
      buildScene(state, TEST_WORLD, 'cave')
    }
    throw new Error('the gambit never came up')
  }

  it('carries its own damage into the label and the roll', () => {
    const state = offered(60)
    expect(state.scene.options.find((option) => option.id === 'a:leapWraith')!.danger).toBe('lethal')
    let worst = 0
    for (let salt = 0; salt < 200; salt += 1) {
      const start = structuredClone(state)
      start.rng.check.a = salt
      const { result } = applyCommand(start, TEST_WORLD, { type: 'choose', optionId: 'a:leapWraith' })
      if (!result.ok || !result.turn) throw new Error('refused')
      worst = Math.max(worst, result.turn.facts.reduce((sum, f) => sum + (f.kind === 'damage' ? f.amount : 0), 0))
    }
    expect(worst).toBe(60)
  })
})

describe('labels', () => {
  it('fills every slot or gives nothing', () => {
    expect(fillLabel('Force the {target}', { target: 'door' })).toBe('Force the door')
    expect(fillLabel('Use the {item} on {target}', { item: 'key' })).toBeNull()
    expect(fillLabel('{constructor}', {})).toBeNull()
    expect(pickLabel(createRng('x').scene, ['{item}', 'Wait'], {})).toBe('Wait')
    expect(pickLabel(createRng('x').scene, ['{item}'], {})).toBeNull()
  })
})
