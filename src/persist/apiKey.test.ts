import { describe, expect, it, vi } from 'vitest'
import { API_KEY_KEY, loadApiKey, removeApiKey, saveApiKey } from './apiKey.ts'
import type { KeyValue } from './save.ts'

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

const broken: KeyValue = {
  getItem: () => {
    throw new Error(MARKER)
  },
  setItem: () => {
    throw new Error(MARKER)
  },
  removeItem: () => {
    throw new Error(MARKER)
  },
}

describe('the API key', () => {
  it('has an entry of its own, trimmed, and removing it clears it', () => {
    const storage = memory()
    expect(saveApiKey(storage, `  ${MARKER}\n`)).toBeNull()
    expect([...storage.values]).toEqual([[API_KEY_KEY, MARKER]])
    expect(loadApiKey(storage)).toBe(MARKER)
    expect(removeApiKey(storage)).toBe(true)
    expect(storage.values.size).toBe(0)
    expect(loadApiKey(storage)).toBeNull()
  })

  it.each(['', '   ', 'two words', 'a\nb', 'é', 'x'.repeat(301)])('refuses %j without storing it', (entered) => {
    const storage = memory()
    expect(saveApiKey(storage, entered)).not.toBeNull()
    expect(storage.values.size).toBe(0)
  })

  it('never repeats a key in a reason or a log when the browser refuses', () => {
    const spies = (['log', 'warn', 'error', 'info', 'debug'] as const).map((level) => vi.spyOn(console, level))
    const reason = saveApiKey(broken, MARKER)
    expect(reason).not.toBeNull()
    expect(reason).not.toContain(MARKER)
    expect(loadApiKey(broken)).toBeNull()
    expect(removeApiKey(broken)).toBe(false)
    for (const spy of spies) expect(spy).not.toHaveBeenCalled()
    vi.restoreAllMocks()
  })
})
