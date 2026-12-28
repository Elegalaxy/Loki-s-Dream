// Saves written before the rule fixes (plan A0) must keep loading and playing on.
// Every push deploys, so a player's game in progress meets the new rules. Never
// regenerate these fixtures: they stand for saves already in a browser.

import { readdirSync, readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { ebbDoors } from '../src/content/index.ts'
import { parseSave, serializeSave } from '../src/persist/save.ts'
import { applyCommand } from '../src/sim/commands.ts'
import { enemiesAt } from '../src/sim/place.ts'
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
