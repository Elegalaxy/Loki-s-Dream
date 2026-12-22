import { describe, expect, it } from 'vitest'
import { ebbDoors } from '../content/index.ts'
import { SAVE_KEY, type KeyValue } from '../persist/save.ts'
import { stateHash } from '../sim/hash.ts'
import { createStore, type Store } from './store.ts'

const STATS = { might: 3, agility: 3, wits: 1, presence: 1 }

function memory(initial: Record<string, string> = {}): KeyValue & { values: Map<string, string> } {
  const values = new Map(Object.entries(initial))
  return {
    values,
    getItem: (key) => values.get(key) ?? null,
    setItem: (key, value) => void values.set(key, value),
    removeItem: (key) => void values.delete(key),
  }
}

const make = (storage: KeyValue | null): Store => createStore(ebbDoors, storage, () => 'store-seed')
const turn = (store: Store): number => store.getSnapshot().session!.state.turn

describe('store', () => {
  it('saves every turn and resumes the same one', () => {
    const storage = memory()
    const first = make(storage)
    first.newGame(STATS, false)
    first.send({ type: 'choose', optionId: first.getSnapshot().session!.state.scene.options[0].id })
    first.sendText('go to the hall')
    const second = make(storage)
    second.continueGame()
    expect(turn(second)).toBe(turn(first))
    expect(second.getSnapshot().session!.transcript).toEqual(first.getSnapshot().session!.transcript)
    expect(stateHash(second.getSnapshot().session!.state)).toBe(stateHash(first.getSnapshot().session!.state))
  })

  it('does not write over a damaged save unless told to', () => {
    const storage = memory({ [SAVE_KEY]: 'not json' })
    const store = make(storage)
    expect(store.getSnapshot().saved?.ok).toBe(false)
    store.newGame(STATS, false)
    expect(store.getSnapshot().session).toBeNull()
    expect(storage.values.get(SAVE_KEY)).toBe('not json')
    store.newGame(STATS, true)
    expect(turn(store)).toBe(0)
    expect(storage.values.get(SAVE_KEY)).not.toBe('not json')
  })

  it('plays without storage and says so', () => {
    const store = make(null)
    store.newGame(STATS, true)
    expect(store.getSnapshot().saveProblem).not.toBeNull()
    expect(store.getSnapshot().session).not.toBeNull()
  })

  it('leaves the turn alone when an action is refused', () => {
    const store = make(memory())
    store.newGame(STATS, false)
    store.sendText('go to the salt well')
    expect(store.getSnapshot().notice).not.toBeNull()
    expect(turn(store)).toBe(0)
  })

  it('asks before lethal free text', () => {
    const storage = memory()
    const store = make(storage)
    store.newGame(STATS, false)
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
