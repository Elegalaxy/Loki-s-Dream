import { describe, expect, it } from 'vitest'
import { ebbDoors, type WorldContent } from '../content/index.ts'
import { SAVE_KEY, saveKey, type KeyValue } from '../persist/save.ts'
import { stateHash } from '../sim/hash.ts'
import { createStore, type Store } from './store.ts'

const STATS = { might: 3, agility: 3, wits: 1, presence: 1 }
const ID = ebbDoors.world.id
/** The Ebb Doors under another id, standing in for a second world. */
const OTHER: WorldContent = { ...ebbDoors, world: { ...ebbDoors.world, id: 'other', name: 'The Other Doors' } }

function memory(initial: Record<string, string> = {}): KeyValue & { values: Map<string, string> } {
  const values = new Map(Object.entries(initial))
  return {
    values,
    getItem: (key) => values.get(key) ?? null,
    setItem: (key, value) => void values.set(key, value),
    removeItem: (key) => void values.delete(key),
  }
}

const make = (storage: KeyValue | null): Store => createStore([ebbDoors], storage, () => 'store-seed')
const turn = (store: Store): number => store.getSnapshot().session!.state.turn

describe('store', () => {
  it('saves every turn and resumes the same one', () => {
    const storage = memory()
    const first = make(storage)
    first.newGame(ID, STATS, false)
    first.send({ type: 'choose', optionId: first.getSnapshot().session!.state.scene.options[0].id })
    first.sendText('go to the hall')
    const second = make(storage)
    second.continueGame(ID)
    expect(turn(second)).toBe(turn(first))
    expect(second.getSnapshot().session!.transcript).toEqual(first.getSnapshot().session!.transcript)
    expect(stateHash(second.getSnapshot().session!.state)).toBe(stateHash(first.getSnapshot().session!.state))
  })

  it('brings the numbers of a saved screen up to date when continuing', () => {
    const storage = memory()
    const first = make(storage)
    first.newGame(ID, STATS, false)
    const now = first.getSnapshot().session!.state.scene.options
    const stale = JSON.parse(storage.values.get(SAVE_KEY)!)
    for (const option of stale.state.scene.options) Object.assign(option, { chance: 1, danger: 'lethal' })
    storage.values.set(SAVE_KEY, JSON.stringify(stale))
    const second = make(storage)
    second.continueGame(ID)
    expect(second.getSnapshot().session!.state.scene.options).toEqual(now)
  })

  it('does not write over a damaged save unless told to', () => {
    const storage = memory({ [SAVE_KEY]: 'not json' })
    const store = make(storage)
    expect(store.getSnapshot().saved[ID]?.ok).toBe(false)
    store.newGame(ID, STATS, false)
    expect(store.getSnapshot().session).toBeNull()
    expect(storage.values.get(SAVE_KEY)).toBe('not json')
    store.newGame(ID, STATS, true)
    expect(turn(store)).toBe(0)
    expect(storage.values.get(SAVE_KEY)).not.toBe('not json')
  })

  it('plays without storage and says so', () => {
    const store = make(null)
    store.newGame(ID, STATS, true)
    expect(store.getSnapshot().saveProblem).not.toBeNull()
    expect(store.getSnapshot().session).not.toBeNull()
  })

  it('leaves the turn alone when an action is refused', () => {
    const store = make(memory())
    store.newGame(ID, STATS, false)
    store.sendText('go to the salt well')
    expect(store.getSnapshot().notice).not.toBeNull()
    expect(turn(store)).toBe(0)
  })

  it('asks before lethal free text', () => {
    const storage = memory()
    const store = make(storage)
    store.newGame(ID, STATS, false)
    const { state } = store.getSnapshot().session!
    // One HP among enemies: an attack can kill.
    state.player.hp = 1
    state.scene = { ...state.scene, locationId: 'lowNet', enemies: [{ id: 'siltCrab', hits: 1 }], exits: ['lowSill'] }
    store.sendText('attack the crab')
    expect(store.getSnapshot().pending?.danger).toMatch(/lethal|catastrophic/)
    expect(turn(store)).toBe(0)
    store.confirm()
    expect(store.getSnapshot().pending).toBeNull()
    expect(turn(store)).toBe(1)
  })
})

describe('store with two worlds', () => {
  const both = (storage: KeyValue): Store => createStore([ebbDoors, OTHER], storage, () => 'store-seed')

  it('keeps a save for each', () => {
    const storage = memory()
    const store = both(storage)
    store.newGame(ID, STATS, false)
    store.send({ type: 'choose', optionId: store.getSnapshot().session!.state.scene.options[0].id })
    store.toStart()
    const first = storage.values.get(SAVE_KEY)
    store.newGame(OTHER.world.id, STATS, false)
    expect(store.getSnapshot().content).toBe(OTHER)
    expect(turn(store)).toBe(0)
    store.sendText('go to the hall')
    expect(storage.values.get(SAVE_KEY)).toBe(first)
    expect(storage.values.get(saveKey('other'))).toBeDefined()

    const again = both(storage)
    again.continueGame(ID)
    expect(again.getSnapshot().content).toBe(ebbDoors)
    expect(turn(again)).toBe(1)
    again.toStart()
    again.continueGame(OTHER.world.id)
    expect(again.getSnapshot().session!.state.worldId).toBe('other')
  })

  it('is not blocked by the other world\u2019s damaged save', () => {
    const storage = memory({ [SAVE_KEY]: 'not json' })
    const store = both(storage)
    expect(store.getSnapshot().saved[ID]?.ok).toBe(false)
    expect(store.getSnapshot().saved.other).toBeNull()
    store.newGame(OTHER.world.id, STATS, false)
    expect(turn(store)).toBe(0)
    expect(store.getSnapshot().saveProblem).toBeNull()
    expect(storage.values.get(SAVE_KEY)).toBe('not json')
  })
})

describe('the world played last', () => {
  it('is the one started or continued, and outlives the store', () => {
    const storage = memory()
    const first = createStore([ebbDoors, OTHER], storage, () => 'store-seed')
    expect(first.getSnapshot().lastWorld).toBeNull()
    first.newGame(ID, STATS, false)
    first.newGame(OTHER.world.id, STATS, false)
    first.toStart()
    expect(first.getSnapshot().lastWorld).toBe(OTHER.world.id)
    const second = createStore([ebbDoors, OTHER], storage, () => 'store-seed')
    second.continueGame(ID)
    second.toStart()
    expect(second.getSnapshot().lastWorld).toBe(ID)
  })
})
