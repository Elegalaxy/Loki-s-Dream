import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'
import { ebbDoors } from '../content/index.ts'
import type { LlmClient, LlmRequest } from '../llm/client.ts'
import { API_KEY_KEY } from '../persist/apiKey.ts'
import { loadStats, PLAYTEST_KEY } from '../persist/playtest.ts'
import type { KeyValue } from '../persist/save.ts'
import { USAGE_KEY } from '../persist/settings.ts'
import { createModelService } from './modelService.ts'
import { reportText, summarize } from './playtestReport.ts'
import { Settings } from './screens/Settings.tsx'
import { createStore } from './store.ts'

const KEY = 'sk-ant-MARKER-0000'
const PLAIN_KEY = 'MARKER-KEY-0000'
const NO_FACTS = JSON.stringify({ gained: [], lost: [], actors: [], endsAt: null, died: [], playerDies: false })
const REST = JSON.stringify({ action: 'rest', target: null, item: null, manner: null, approach: null, goal: null, needs: [], absent: null, confidence: 0.9 })
const USAGE = { inputTokens: 100, cachedTokens: 300, cacheWriteTokens: 0, outputTokens: 20 }

function memory(entries: [string, string][] = []): KeyValue & { values: Map<string, string> } {
  const values = new Map(entries)
  return {
    values,
    getItem: (key) => values.get(key) ?? null,
    setItem: (key, value) => void values.set(key, value),
    removeItem: (key) => void values.delete(key),
  }
}

const answering = (prose: (request: LlmRequest) => string | null): LlmClient => ({
  async complete(request) {
    if (request.role === 'understand') return { ok: true, text: REST, usage: USAGE }
    if (request.role === 'extract') return { ok: true, text: NO_FACTS, usage: USAGE }
    const text = prose(request)
    return text === null ? { ok: false, error: 'network' } : { ok: true, text, usage: USAGE }
  },
})

async function play(key: string, prose: (request: LlmRequest) => string | null, words: string) {
  const storage = memory([[API_KEY_KEY, key]])
  const service = createModelService(storage, () => answering(prose))
  const store = createStore([ebbDoors], storage, () => 'report-seed', service)
  store.newGame(ebbDoors.world.id, { might: 3, agility: 3, wits: 1, presence: 1 }, false)
  store.sendText(words)
  await vi.waitFor(() => {
    expect(store.getSnapshot().session!.state.turn).toBe(1)
    expect(store.getSnapshot().writing).toEqual([])
  })
  return { storage, service, store }
}

const report = ({ getSnapshot }: ReturnType<typeof createModelService>): string => {
  const { playtest, usage, narrator } = getSnapshot()
  return reportText(playtest, usage, narrator)
}

describe('the playtest report', () => {
  it.each([KEY, PLAIN_KEY])('never holds the key, even when it is typed (%s)', async (key) => {
    const { service, storage } = await play(key, () => 'You rest a while.', `rest ${key}`)
    expect(report(service)).toContain('typed "rest [key removed]"')
    expect(report(service)).not.toContain(key)
    expect(storage.values.get(PLAYTEST_KEY)).not.toContain(key)
    expect(renderToStaticMarkup(<Settings service={service} onBack={() => {}} />)).not.toContain(key)
  })

  it('counts a passed turn by role and survives a reload', async () => {
    const { service, storage } = await play(KEY, () => 'You rest a while.', 'rest')
    const found = summarize(service.getSnapshot().playtest)
    expect(found.roles.map((role) => role.calls)).toEqual([1, 1, 1])
    expect(found.hitRate).toBe(0.75)
    expect(found.costPerTurn).toBeCloseTo(found.cost)
    expect(report(service)).toContain('turn 1 | typed "rest" | read: model | passed')
    expect(loadStats(storage)).toEqual(service.getSnapshot().playtest)
  })

  it('counts rejected passages and failed calls', async () => {
    const rejected = await play(KEY, () => 'word '.repeat(300), 'rest')
    expect(rejected.service.getSnapshot().playtest).toMatchObject({ turns: 1, rejectedTurns: 1, plainRejected: 1, plainError: 0, violations: { tooLong: 2 } })
    const failed = await play(KEY, () => null, 'rest')
    expect(failed.service.getSnapshot().playtest).toMatchObject({ plainError: 1, errors: { network: 1 } })
    expect(report(failed.service)).toContain('plain line, error: network')
  })

  it('logs a chosen action by its label', async () => {
    const { service, store } = await play(KEY, () => 'You rest a while.', 'rest')
    const option = store.getSnapshot().session!.state.scene.options[0]
    store.send({ type: 'choose', optionId: option.id })
    await vi.waitFor(() => expect(service.getSnapshot().playtest.turns).toBe(2))
    expect(service.getSnapshot().playtest.log[1]).toMatchObject({ said: option.label, typed: false, read: null })
  })

  it('loads an older token count, and reset clears it but keeps the key', () => {
    const old = JSON.stringify({ 'claude-sonnet-5-6': { inputTokens: 1000, cachedTokens: 0, cacheWriteTokens: 0, outputTokens: 1000 } })
    const storage = memory([[API_KEY_KEY, KEY], [USAGE_KEY, old]])
    const service = createModelService(storage, () => answering(() => ''))
    const page = () => renderToStaticMarkup(<Settings service={service} onBack={() => {}} />)
    expect(page()).toContain('$0.0120')
    expect(page()).toContain('Nothing recorded yet')
    service.resetReport()
    expect(page()).toContain('No calls yet')
    expect(storage.values.has(USAGE_KEY)).toBe(false)
    expect(storage.values.get(API_KEY_KEY)).toBe(KEY)
  })
})
