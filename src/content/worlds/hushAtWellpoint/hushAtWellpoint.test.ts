// Wellpoint's data on its own: every id resolves, every place and beat can be
// reached in story order, and no place is without a way out.

import { describe, expect, it } from 'vitest'
import { applyCommand } from '../../../sim/commands.ts'
import { createGame } from '../../../sim/game.ts'
import { buildScene } from '../../../sim/scene.ts'
import { beats, endings } from './beats.ts'
import { enemies } from './enemies.ts'
import { hushAtWellpoint } from './index.ts'
import { items, startItems, survivalRewards } from './items.ts'
import { clues, doors, locations } from './locations.ts'
import { npcs } from './npcs.ts'
import { options } from './options.ts'

const START = 'oldJetty'
const has = (table: object, id: string): void => expect(Object.keys(table), id).toContain(id)

describe('Wellpoint ids', () => {
  it('match their keys', () => {
    for (const table of [locations, npcs, enemies, items, clues, doors, endings]) {
      for (const [key, entry] of Object.entries(table)) expect(entry.id).toBe(key)
    }
    expect(new Set(options.map((option) => option.id)).size).toBe(options.length)
  })

  it('all resolve', () => {
    for (const item of [...startItems, ...survivalRewards.modest, ...survivalRewards.mythic]) has(items, item)
    for (const place of Object.values(locations)) {
      for (const exit of place.exits) has(locations, exit.to)
      for (const id of place.npcs) has(npcs, id)
      for (const id of place.enemies) has(enemies, id)
      for (const id of place.items) has(items, id)
      for (const id of place.clues) has(clues, id)
      if (place.doorId !== null) has(doors, place.doorId)
    }
    for (const npc of Object.values(npcs)) has(clues, npc.clue!)
    for (const beat of beats) if (beat.closesDoor !== null) has(doors, beat.closesDoor)
    for (const option of options) {
      has(locations, option.locationId)
      const { action, target } = option.intent
      const place = locations[option.locationId]
      if (option.beat !== null) expect(beats.map((beat) => beat.id)).toContain(option.beat)
      if (option.ending !== null) has(endings, option.ending)
      if (action === 'go') expect(place.exits.map((exit) => exit.to)).toContain(target)
      if (action === 'talk') expect(place.npcs).toContain(target)
      if (action === 'attack') expect(place.enemies).toContain(target)
    }
  })
})

describe('Wellpoint map', () => {
  it('reaches every location, meeting every beat trigger in order', () => {
    const flags = new Set<string>()
    const reachable = (): Set<string> => {
      const seen = new Set([START])
      for (const id of seen) {
        for (const exit of locations[id].exits) {
          if (exit.requiresFlag === null || flags.has(exit.requiresFlag)) seen.add(exit.to)
        }
      }
      return seen
    }
    for (const [index, beat] of beats.entries()) {
      expect([...reachable()], beat.id).toContain(beat.trigger.locationId)
      if (beat.trigger.flag !== null) expect([...flags], beat.id).toContain(beat.trigger.flag)
      for (const flag of beat.sets) flags.add(flag)
      const fired = beats.slice(0, index + 1).map((entry) => entry.id)
      for (const option of options) {
        if (option.setsFlag === null || option.beat === null || !fired.includes(option.beat)) continue
        if (reachable().has(option.locationId)) flags.add(option.setsFlag)
      }
    }
    expect([...reachable()].sort()).toEqual(Object.keys(locations).sort())
  })

  it('gives every location an exit that no flag guards', () => {
    for (const place of Object.values(locations)) {
      expect(place.exits.some((exit) => exit.requiresFlag === null), place.id).toBe(true)
    }
  })
})

describe('Wellpoint names', () => {
  // The narration check looks for a name as whole words, so a longer name must not hold a shorter one.
  it('never hold another thing’s name', () => {
    const things = [locations, doors, npcs, enemies, items].flatMap((table) => Object.values(table))
    const bare = (name: string): string => name.toLowerCase().replace(/^the /, '')
    for (const thing of things) {
      for (const other of things) {
        if (thing === other) continue
        expect(` ${bare(thing.name)} `, `${thing.id} holds ${other.id}`).not.toContain(` ${bare(other.name)} `)
      }
    }
  })

  it('waits at the first, third and fifth beats, and at no other', () => {
    expect(beats.map((beat) => beat.waits === true)).toEqual([true, false, true, false, true, false])
  })
})

describe('Wellpoint while the player waits', () => {
  /** Rests in the town with the earlier beats done, and reads the beat index. */
  function rested(index: number, turns: number): number {
    const { world } = hushAtWellpoint
    const made = createGame(world, 'waiting', { might: 2, agility: 3, wits: 1, presence: 2 })
    if (!made.ok) throw new Error(made.reason)
    let state = made.state
    state.beat = { index, freeTurns: 0 }
    for (const beat of beats.slice(0, index)) for (const flag of beat.sets) state.flags[flag] = 1
    buildScene(state, world, 'postOffice')
    for (let turn = 0; turn < turns; turn += 1) {
      const applied = applyCommand(state, world, { type: 'intent', intent: { action: 'rest', target: null, item: null }, confirmed: true })
      if (!applied.result.ok) throw new Error(applied.result.reason)
      state = applied.state
    }
    return state.beat.index
  }

  it.each([0, 2, 4])('never brings beat %i by standing still', (index) => {
    expect(rested(index, 60)).toBe(index)
  })

  it.each([1, 3, 5])('brings beat %i after ten turns in town', (index) => {
    expect(rested(index, 9)).toBe(index)
    expect(rested(index, 10)).toBe(index + 1)
  })
})
