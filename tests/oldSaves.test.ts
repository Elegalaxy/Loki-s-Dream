// Saves written before the rule fixes (plan A0) must keep loading and playing on.
// Every push deploys, so a player's game in progress meets the new rules. Never
// regenerate these fixtures: they stand for saves already in a browser.

import { readdirSync, readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { ebbDoors } from '../src/content/index.ts'
import { parseSave, serializeSave } from '../src/persist/save.ts'
import { applyCommand } from '../src/sim/commands.ts'
import { stateHash } from '../src/sim/hash.ts'
import { enemiesAt, openExits } from '../src/sim/place.ts'
import { buildScene, refreshScene } from '../src/sim/scene.ts'
import type { GameState } from '../src/sim/types.ts'

const { world } = ebbDoors
const folder = new URL('./fixtures/', import.meta.url)
const fixtures = readdirSync(folder).filter((name) => name.endsWith('.json')).sort()

function load(raw: string): GameState {
  const loaded = parseSave(raw, world)
  if (!loaded.ok) throw new Error(loaded.reason)
  return loaded.state
}

/** An enemy left standing must have a hit to take, wherever it is. */
function sound(state: GameState): void {
  for (const locationId of Object.keys(world.locations)) {
    for (const enemy of enemiesAt(state, world, locationId)) {
      expect(enemy.hits, `${enemy.id} at ${locationId}`).toBeGreaterThanOrEqual(1)
    }
  }
}

/** Takes one offered choice, moving on to the next when one is refused. */
function chooseOne(state: GameState, from: number): GameState {
  const { options } = state.scene
  for (let i = 0; i < options.length; i += 1) {
    const applied = applyCommand(state, world, { type: 'choose', optionId: options[(from + i) % options.length].id })
    if (applied.result.ok && applied.result.turn?.tier) return applied.state
  }
  throw new Error(`no choice was taken at ${state.scene.locationId}`)
}

describe('saves from before the rule fixes', () => {
  it('has every fixture', () => {
    expect(fixtures).toHaveLength(8)
  })

  it.each(fixtures)('%s loads, plays on and loads again', (name) => {
    let state = load(readFileSync(new URL(name, folder), 'utf8'))
    sound(state)
    for (let turn = 0; turn < 30 && state.phase === 'play'; turn += 1) {
      state = chooseOne(state, turn)
      sound(state)
    }
    expect(load(serializeSave(state, []))).toEqual(state)
  })
})

describe('the screen of an old save, brought up to date', () => {
  const read = (name: string): GameState => load(readFileSync(new URL(name, folder), 'utf8'))

  it.each(fixtures)('%s keeps its choices, with the numbers today’s rules give', (name) => {
    const saved = read(name)
    const before = structuredClone(saved)
    const state = refreshScene(saved, world)
    expect(saved).toEqual(before)
    expect({ ...state, scene: null }).toEqual({ ...before, scene: null })
    if (state.phase !== 'play') return expect(state).toEqual(before)

    const words = (from: GameState) => from.scene.options.map(({ id, label, intent }) => ({ id, label, intent }))
    const kept = new Set(state.scene.options.map((option) => option.id))
    expect(state.scene.options.length).toBeGreaterThan(0)
    expect(words(state)).toEqual(words(before).filter((option) => kept.has(option.id)))

    // Each one left is taken, costs a turn and shows the numbers the turn is played with.
    for (const option of state.scene.options) {
      const { result } = applyCommand(state, world, { type: 'choose', optionId: option.id })
      if (!result.ok || !result.turn?.tier) throw new Error(`${option.id} was not taken`)
      expect(result.turn.danger, option.id).toBe(option.danger)
      if (option.chance !== null) expect(result.turn.chance, option.id).toBe(option.chance)
    }
    // And each one dropped would not have been.
    for (const option of before.scene.options.filter((entry) => !kept.has(entry.id))) {
      const { result } = applyCommand(before, world, { type: 'choose', optionId: option.id })
      expect(result.ok && result.turn?.tier, option.id).toBeFalsy()
    }
    expect(refreshScene(state, world)).toEqual(state)
  })

  it('drops the way the new rules shut', () => {
    const state = refreshScene(read('flatsBeforeWrongway.json'), world)
    expect(state.scene.exits).toEqual(openExits(state, world, 'flats'))
    expect(state.scene.exits).not.toContain('wrongPorch')
    expect(state.scene.options.map((option) => option.intent.target)).not.toContain('wrongPorch')
  })

  it('replaces numbers that no longer hold', () => {
    const saved = read('turn0.json')
    for (const option of saved.scene.options) Object.assign(option, { chance: 1, danger: 'catastrophic' })
    const state = refreshScene(saved, world)
    expect(state.scene.options.map(({ chance, danger }) => [chance, danger])).not.toContainEqual([1, 'catastrophic'])
    expect(state.rng).toEqual(saved.rng)
  })

  it('never leaves a screen with no choice, and draws nothing to fill it', () => {
    const saved = read('turn0.json')
    const gone = { action: 'go', target: 'farSide', item: null } as const
    saved.scene.options = saved.scene.options.map((option) => ({ ...option, intent: gone }))
    const state = refreshScene(saved, world)
    expect(state.scene.options.length).toBeGreaterThan(0)
    expect(state.rng).toEqual(saved.rng)
    expect(state.turn).toBe(saved.turn)
  })

  it('changes nothing in a game played under today’s rules', () => {
    let state = read('turn0.json')
    buildScene(state, world, state.scene.locationId)
    for (let turn = 0; turn < 120 && state.phase === 'play'; turn += 1) {
      expect(stateHash(refreshScene(state, world)), `turn ${turn}`).toBe(stateHash(state))
      state = chooseOne(state, turn)
    }
  })
})
