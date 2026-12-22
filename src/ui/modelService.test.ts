import { describe, expect, it, vi } from 'vitest'
import { ebbDoors } from '../content/index.ts'
import { createFakeClient, type Scripted } from '../llm/fake.ts'
import { API_KEY_KEY } from '../persist/apiKey.ts'
import { SAVE_KEY, writeSave, type KeyValue } from '../persist/save.ts'
import { addUsage, saveSettings, SETTINGS_KEY, USAGE_KEY } from '../persist/settings.ts'
import { createGame } from '../sim/game.ts'
import { createModelService } from './modelService.ts'

const MARKER = 'MARKER-KEY-0000'

function memory(): KeyValue & { values: Map<string, string> } {
  const values = new Map<string, string>()
  return {
    values,
    getItem: (key) => values.get(key) ?? null,
    setItem: (key, value) => void values.set(key, value),
    removeItem: (key) => void values.delete(key),
  }
}

function make(script: Scripted[] = []) {
  const storage = memory()
  const keys: string[] = []
  const service = createModelService(storage, (key) => {
    keys.push(key)
    return createFakeClient(script)
  })
  return { storage, service, keys }
}

describe('the model service', () => {
  it('has no client until a key is saved, and none after it is removed', () => {
    const { storage, service, keys } = make()
    expect(service.current().client).toBeNull()
    expect(service.saveKey(MARKER)).toBe(true)
    expect(service.current().client).not.toBeNull()
    expect(service.current().client).toBe(service.current().client)
    expect(keys).toEqual([MARKER])
    service.removeKey()
    expect(service.current().client).toBeNull()
    expect(storage.values.has(API_KEY_KEY)).toBe(false)
  })

  it('stops using a key that was refused until it is changed or passes a test', async () => {
    const { service } = make(['ok'])
    service.saveKey(MARKER)
    service.report('rateLimit')
    expect(service.current().client).not.toBeNull()
    service.report(null)
    expect(service.getSnapshot().problem).toBeNull()
    service.report('auth')
    service.report(null)
    expect(service.current()).toMatchObject({ client: null, off: 'auth' })
    await service.test()
    expect(service.current().client).not.toBeNull()
    service.report('credit')
    service.saveKey(MARKER)
    expect(service.getSnapshot()).toMatchObject({ off: false, problem: null })
  })

  it('keeps the key out of its snapshot and its logs', async () => {
    const spies = (['log', 'warn', 'error', 'info', 'debug'] as const).map((level) => vi.spyOn(console, level))
    const { service } = make(['ok'])
    service.saveKey(MARKER)
    await service.test()
    expect(service.getSnapshot().keyStatus).toEqual({ kind: 'works' })
    expect(service.getSnapshot().usage['claude-haiku-5-5']?.inputTokens).toBe(100)
    expect(JSON.stringify(service.getSnapshot())).not.toContain(MARKER)
    for (const spy of spies) expect(JSON.stringify(spy.mock.calls)).not.toContain(MARKER)
    vi.restoreAllMocks()
  })

  it('keeps the key in no other entry', () => {
    const { storage, service } = make()
    service.saveKey(MARKER)
    const made = createGame(ebbDoors.world, 'key', { might: 3, agility: 3, wits: 1, presence: 1 })
    if (!made.ok) throw new Error(made.reason)
    writeSave(storage, ebbDoors.world, made.state, [])
    saveSettings(storage, { narrator: 'claude-haiku-5-5' })
    addUsage(storage, [{ model: 'claude-haiku-5-5', usage: { inputTokens: 1, cachedTokens: 0, cacheWriteTokens: 0, outputTokens: 1 } }])
    for (const key of [SAVE_KEY, SETTINGS_KEY, USAGE_KEY]) {
      expect(storage.values.get(key)).toBeDefined()
      expect(storage.values.get(key)).not.toContain(MARKER)
    }
  })

  it.each<[Scripted, unknown]>([
    [{ ok: false, error: 'auth' }, { kind: 'failed', error: 'auth' }],
    [{ ok: false, error: 'truncated' }, { kind: 'works' }],
  ])('reports a test answered with %j', async (reply, status) => {
    const { service } = make([reply])
    service.saveKey(MARKER)
    await service.test()
    expect(service.getSnapshot().keyStatus).toEqual(status)
  })

  it('drops a test result for a key that has since been removed', async () => {
    const { service } = make(['ok'])
    service.saveKey(MARKER)
    const testing = service.test()
    service.removeKey()
    await testing
    expect(service.getSnapshot().keyStatus).toEqual({ kind: 'removed' })
  })
})
