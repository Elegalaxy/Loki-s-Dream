import { describe, expect, it } from 'vitest'
import { applyCommand } from '../sim/commands.ts'
import { TEST_STATS, TEST_WORLD } from '../sim/fixtures.ts'
import { createGame } from '../sim/game.ts'
import { stateHash } from '../sim/hash.ts'
import type { GameState } from '../sim/types.ts'
import { loadSave, MAX_SAVE_LENGTH, parseSave, SAVE_KEY, saveKey, serializeSave, writeSave, type KeyValue } from './save.ts'

const KEY = saveKey(TEST_WORLD.id)

function memory(initial?: string): KeyValue & { read(): string | null } {
  const data = new Map<string, string>(initial === undefined ? [] : [[KEY, initial]])
  return {
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => void data.set(key, value),
    removeItem: (key) => void data.delete(key),
    read: () => data.get(KEY) ?? null,
  }
}

/** A few turns in, so the log holds real facts. */
function played(): GameState {
  const made = createGame(TEST_WORLD, 'save', TEST_STATS)
  if (!made.ok) throw new Error(made.reason)
  let state = made.state
  for (let turn = 0; turn < 12 && state.phase === 'play'; turn += 1) {
    const [option] = state.scene.options
    state = applyCommand(state, TEST_WORLD, { type: 'choose', optionId: option.id }).state
  }
  return state
}

const prose = [{ turn: 1, text: 'The water is low.' }]

/** A good save with one part broken. */
function broken(change: (save: { state: Record<string, any>; version: unknown; transcript: unknown }) => void): string {
  const save = JSON.parse(serializeSave(played(), prose))
  change(save)
  return JSON.stringify(save)
}

describe('the save', () => {
  it('keeps the Ebb Doors on the first key and gives other worlds their own', () => {
    expect(saveKey('ebbDoors')).toBe(SAVE_KEY)
    expect(SAVE_KEY).toBe('lokis-dream.save.v1')
    expect(saveKey('emberedSpire')).toBe('lokis-dream.save.v1.emberedSpire')
  })

  it('gives Threadcaller Station its own slot, and a new game there leaves the others as they were', () => {
    const station = { ...TEST_WORLD, id: 'threadcallerStation' }
    expect(saveKey(station.id)).toBe('lokis-dream.save.v1.threadcallerStation')
    const others = [SAVE_KEY, saveKey('emberedSpire')]
    const data = new Map(others.map((key) => [key, `the bytes of ${key}`]))
    const storage: KeyValue = {
      getItem: (key) => data.get(key) ?? null,
      setItem: (key, value) => void data.set(key, value),
      removeItem: (key) => void data.delete(key),
    }
    const made = createGame(station, 'new', TEST_STATS)
    if (!made.ok) throw new Error(made.reason)
    expect(writeSave(storage, station, made.state, [], true)).toEqual({ ok: true })
    expect(loadSave(storage, station)).toMatchObject({ ok: true })
    for (const key of others) expect(data.get(key)).toBe(`the bytes of ${key}`)
  })

  it('gives The Hush at Wellpoint its own slot, and a new game there leaves the others as they were', () => {
    const wellpoint = { ...TEST_WORLD, id: 'hushAtWellpoint' }
    expect(saveKey(wellpoint.id)).toBe('lokis-dream.save.v1.hushAtWellpoint')
    const others = [SAVE_KEY, saveKey('emberedSpire'), saveKey('threadcallerStation')]
    const data = new Map(others.map((key) => [key, `the bytes of ${key}`]))
    const storage: KeyValue = {
      getItem: (key) => data.get(key) ?? null,
      setItem: (key, value) => void data.set(key, value),
      removeItem: (key) => void data.delete(key),
    }
    const made = createGame(wellpoint, 'new', TEST_STATS)
    if (!made.ok) throw new Error(made.reason)
    expect(writeSave(storage, wellpoint, made.state, [], true)).toEqual({ ok: true })
    expect(loadSave(storage, wellpoint)).toMatchObject({ ok: true })
    for (const key of others) expect(data.get(key)).toBe(`the bytes of ${key}`)
  })

  it('keeps the state, its hash and the prose', () => {
    const storage = memory()
    const state = played()
    expect(loadSave(storage, TEST_WORLD)).toBeNull()
    expect(writeSave(storage, TEST_WORLD, state, prose)).toEqual({ ok: true })
    const loaded = loadSave(storage, TEST_WORLD)
    if (!loaded?.ok) throw new Error('did not load')
    expect(stateHash(loaded.state)).toBe(stateHash(state))
    expect(loaded.transcript).toEqual(prose)
  })

  it.each([
    ['cut-off text', '{"version":1,', 'corrupt'],
    ['not an object', '[]', 'corrupt'],
    ['no version', '{}', 'oldVersion'],
    ['an older version', broken((s) => (s.version = 0)), 'oldVersion'],
    ['a newer version', broken((s) => (s.version = 2)), 'newVersion'],
    ['too much text', ' '.repeat(MAX_SAVE_LENGTH + 1), 'tooLarge'],
    ['an unknown location', broken((s) => (s.state.scene.locationId = 'moon')), 'corrupt'],
    ['an unknown item', broken((s) => s.state.player.items.push('constructor')), 'corrupt'],
    ['text for HP', broken((s) => (s.state.player.hp = 'full')), 'corrupt'],
    ['no streams', broken((s) => delete s.state.rng), 'corrupt'],
    ['an unknown fact', broken((s) => s.state.log[0].facts.push({ kind: 'wish' })), 'corrupt'],
    ['another world', broken((s) => (s.state.worldId = 'elsewhere')), 'corrupt'],
    ['bad prose', broken((s) => (s.transcript = [{ turn: 'one' }])), 'corrupt'],
  ])('rejects %s and leaves it in place', (_name, raw, problem) => {
    expect(parseSave(raw, TEST_WORLD)).toMatchObject({ ok: false, problem })
    const storage = memory(raw)
    expect(writeSave(storage, TEST_WORLD, played(), []).ok).toBe(false)
    expect(storage.read()).toBe(raw)
    expect(writeSave(storage, TEST_WORLD, played(), [], true)).toEqual({ ok: true })
  })

  it('reports storage that throws instead of crashing', () => {
    const refusing: KeyValue = {
      getItem: () => { throw new Error('blocked') },
      setItem: () => { throw new Error('full') },
      removeItem: () => {},
    }
    expect(loadSave(refusing, TEST_WORLD)).toMatchObject({ ok: false, problem: 'unreadable' })
    expect(writeSave(refusing, TEST_WORLD, played(), [], true).ok).toBe(false)
  })
})
