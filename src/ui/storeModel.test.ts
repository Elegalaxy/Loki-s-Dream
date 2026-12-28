import { renderToStaticMarkup } from 'react-dom/server'
import { createElement } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { ebbDoors } from '../content/index.ts'
import { LLM_ERRORS, type CallUsage, type LlmClient, type LlmError, type LlmReply, type LlmRequest } from '../llm/client.ts'
import { loadSave, SAVE_KEY, type KeyValue } from '../persist/save.ts'
import { stateHash } from '../sim/hash.ts'
import { StoryLog } from './components/StoryLog.tsx'
import { createStore, type ModelLink, type Store } from './store.ts'

const STATS = { might: 3, agility: 3, wits: 1, presence: 1 }
const USAGE = { inputTokens: 1, cachedTokens: 0, cacheWriteTokens: 0, outputTokens: 1 }
const NO_FACTS = JSON.stringify({ gained: [], lost: [], actors: [], endsAt: null, died: [], playerDies: false })
const reading = (patch: Record<string, unknown> = {}): string =>
  JSON.stringify({ action: 'rest', target: null, item: null, manner: null, approach: null, goal: null, needs: [], absent: null, confidence: 0.9, ...patch })

function memory(): KeyValue & { values: Map<string, string> } {
  const values = new Map<string, string>()
  return {
    values,
    getItem: (key) => values.get(key) ?? null,
    setItem: (key, value) => void values.set(key, value),
    removeItem: (key) => void values.delete(key),
  }
}

/** A client whose calls wait until the test answers them. */
function held() {
  const waiting: { request: LlmRequest; answer: (reply: LlmReply) => void }[] = []
  const client: LlmClient = {
    complete: (request) => new Promise((answer) => waiting.push({ request, answer })),
  }
  const next = async () => {
    await vi.waitFor(() => expect(waiting.length).toBeGreaterThan(0))
    return waiting.shift()!
  }
  return {
    client,
    waiting,
    next,
    async text(role: LlmRequest['role'], text: string) {
      const call = await next()
      expect(call.request.role).toBe(role)
      call.answer({ ok: true, text, usage: USAGE })
    },
    async fail(error: LlmError) {
      ;(await next()).answer({ ok: false, error })
    },
  }
}

function make(storage = memory()) {
  const model = held()
  const reported: (LlmError | null)[] = []
  const calls: CallUsage[] = []
  let off: LlmError | null = null
  const link: ModelLink = {
    current: () => ({ client: off ? null : model.client, off }),
    record: (spent) => void calls.push(...spent),
    report(error) {
      reported.push(error)
      if (error === 'auth' || error === 'credit') off = error
    },
  }
  const store = createStore([ebbDoors], storage, () => 'store-seed', link)
  store.newGame(ebbDoors.world.id, STATS, false)
  return { store, model, storage, reported, calls }
}

const session = (store: Store) => store.getSnapshot().session!
const choose = (store: Store): void => store.send({ type: 'choose', optionId: session(store).state.scene.options[0].id })
const entry = (store: Store, turn: number) => session(store).transcript.find((other) => other.turn === turn)!
const written = (store: Store) => vi.waitFor(() => expect(store.getSnapshot().writing).toEqual([]))

/** Prose and its list of facts, for one turn. */
async function tell(model: ReturnType<typeof held>, prose: string): Promise<void> {
  await model.text('narrate', prose)
  await model.text('extract', NO_FACTS)
}

describe('playing with a model', () => {
  it('applies the turn at once and lets the player act before its prose arrives', async () => {
    const { store, model, calls } = make()
    choose(store)
    expect(session(store).state.turn).toBe(1)
    expect(store.getSnapshot().writing).toEqual([1])
    expect(entry(store, 1).plain).toBe('waiting')
    choose(store)
    expect(session(store).state.turn).toBe(2)
    expect(store.getSnapshot().writing).toEqual([1, 2])

    // One at a time and in order: only turn 1 has been asked for.
    await vi.waitFor(() => expect(model.waiting).toHaveLength(1))
    await tell(model, 'First passage.')
    await tell(model, 'Second passage.')
    await written(store)
    expect(session(store).transcript).toEqual([
      { turn: 1, text: 'First passage.' },
      { turn: 2, text: 'Second passage.' },
    ])
    expect(session(store).state.turn).toBe(2)
    expect(calls).toHaveLength(4)
  })

  it('keeps a question on screen when late prose arrives', async () => {
    const { store, model } = make()
    choose(store)
    store.send({ type: 'intent', intent: { action: 'go', target: 'nowhere', item: null }, confirmed: false })
    const { notice } = store.getSnapshot()
    expect(notice).not.toBeNull()
    await tell(model, 'Late.')
    await written(store)
    expect(store.getSnapshot().notice).toBe(notice)
  })

  it('shows the plain account as interrupted after a reload', () => {
    const { store, storage } = make()
    choose(store)
    const again = createStore([ebbDoors], storage, () => 'x')
    again.continueGame(ebbDoors.world.id)
    expect(stateHash(session(again).state)).toBe(stateHash(session(store).state))
    expect(entry(again, 1).plain).toBe('waiting')
    const page = renderToStaticMarkup(createElement(StoryLog, { opening: ebbDoors.story.opening, transcript: session(again).transcript }))
    expect(page).toContain('Plain text: interrupted')
    expect(page).toContain(entry(again, 1).text)
  })

  it.each(['newGame', 'toStart'] as const)('drops prose still coming on %s', async (leave) => {
    const { store, model, storage, reported } = make()
    choose(store)
    const old = await model.next()
    if (leave === 'toStart') store.toStart()
    else store.newGame(ebbDoors.world.id, STATS, false)
    expect(old.request.signal?.aborted).toBe(true)
    const saved = storage.values.get(SAVE_KEY)
    old.answer({ ok: true, text: 'From the old game.', usage: USAGE })
    await new Promise((resolve) => setTimeout(resolve, 0))
    expect(storage.values.get(SAVE_KEY)).toBe(saved)
    // Anything still asked for the old game is already aborted, so the client sends nothing.
    expect(model.waiting.every((call) => call.request.signal?.aborted)).toBe(true)
    expect(reported).toEqual([])
    expect(store.getSnapshot().writing).toEqual([])
  })

  it.each(LLM_ERRORS)('shows the plain account with its reason when narration fails with %s', async (error) => {
    const { store, model, storage, reported } = make()
    choose(store)
    const plain = entry(store, 1).text
    await model.fail(error)
    // A reply that came out wrong is asked for once more.
    if (error === 'truncated' || error === 'badOutput') await model.fail(error)
    await written(store)
    expect(entry(store, 1)).toEqual({ turn: 1, text: plain, plain: error })
    expect(reported).toEqual([error])
    const loaded = loadSave(storage, ebbDoors.world)
    expect(loaded?.ok && loaded.transcript[0].plain).toBe(error)

    // With a refused key or no credit the next turn asks nothing and says why.
    choose(store)
    const stopped = error === 'auth' || error === 'credit'
    expect(entry(store, 2).plain).toBe(stopped ? error : 'waiting')
    expect(store.getSnapshot().writing).toEqual(stopped ? [] : [2])
  })

  it('reads typed words first and takes nothing else meanwhile', async () => {
    const { store, model } = make()
    store.sendText('sit a while')
    expect(store.getSnapshot().reading).toBe('sit a while')
    store.sendText('sit a while')
    choose(store)
    expect(session(store).state.turn).toBe(0)
    await model.text('understand', reading())
    await tell(model, 'You rest.')
    await written(store)
    expect(store.getSnapshot().reading).toBeNull()
    expect(session(store).state.turn).toBe(1)
    expect(session(store).state.log[0].intent.action).toBe('rest')
    expect(model.waiting).toHaveLength(0)
  })

  it('does nothing with words whose reading was cancelled', async () => {
    const { store, model } = make()
    store.sendText('sit a while')
    const call = await model.next()
    store.cancelReading()
    expect(call.request.signal?.aborted).toBe(true)
    choose(store)
    call.answer({ ok: true, text: reading(), usage: USAGE })
    await new Promise((resolve) => setTimeout(resolve, 0))
    expect(session(store).state.turn).toBe(1)
  })

  it.each(LLM_ERRORS)('still takes a turn or says why when reading fails with %s', async (error) => {
    const { store, model, reported } = make()
    store.sendText('go to the hall')
    await model.fail(error)
    if (error === 'truncated' || error === 'badOutput') await model.fail(error)
    await vi.waitFor(() => expect(store.getSnapshot().reading).toBeNull())
    expect(session(store).state.turn).toBe(1)
    const improvised = ['refusal', 'truncated', 'badOutput'].includes(error)
    expect(session(store).state.log[0].intent.action).toBe(improvised ? 'improvise' : 'go')
    expect(reported[0]).toBe(error)
  })

  it('refuses a named thing that is not there at no turn cost', async () => {
    const { store, model } = make()
    store.sendText('slay the dragon')
    await model.text('understand', reading({ action: 'attack', absent: 'dragon' }))
    await vi.waitFor(() => expect(store.getSnapshot().reading).toBeNull())
    expect(session(store).state.turn).toBe(0)
    expect(store.getSnapshot().notice).not.toBeNull()
  })

  it('asks before lethal words the model read, and applies them once', async () => {
    const { store, model } = make()
    const { state } = session(store)
    state.player.hp = 1
    state.scene = { ...state.scene, locationId: 'lowNet', enemies: [{ id: 'siltCrab', hits: 1 }], exits: ['lowSill'] }
    store.sendText('go at the crab')
    await model.text('understand', reading({ action: 'attack', target: 'siltCrab' }))
    await vi.waitFor(() => expect(store.getSnapshot().pending).not.toBeNull())
    expect(session(store).state.turn).toBe(0)
    store.confirm()
    store.confirm()
    expect(session(store).state.turn).toBe(1)
  })
})
