import { describe, expect, it } from 'vitest'
import type { KeyValue } from './save.ts'
import { addUsage, DEFAULT_SETTINGS, loadSettings, loadUsage, saveSettings, SETTINGS_KEY, USAGE_KEY } from './settings.ts'

function memory(initial?: string): KeyValue {
  const data = new Map<string, string>(initial === undefined ? [] : [[SETTINGS_KEY, initial]])
  return {
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => void data.set(key, value),
    removeItem: (key) => void data.delete(key),
  }
}

describe('the settings', () => {
  it('round trip', () => {
    const storage = memory()
    expect(saveSettings(storage, { narrator: 'claude-haiku-5-5' })).toBe(true)
    expect(loadSettings(storage)).toEqual({ narrator: 'claude-haiku-5-5' })
  })

  it.each([undefined, 'null', '{', '{"narrator":"gpt"}', '7'])('fall back to the default for %s', (raw) => {
    expect(loadSettings(memory(raw))).toEqual(DEFAULT_SETTINGS)
  })
})

describe('the token count', () => {
  const usage = { inputTokens: 100, cachedTokens: 5, cacheWriteTokens: 2, outputTokens: 20 }

  it('adds up by model and ignores models it does not know', () => {
    const storage = memory()
    addUsage(storage, [{ model: 'claude-haiku-5-5', usage }, { model: 'other', usage }])
    addUsage(storage, [{ model: 'claude-haiku-5-5', usage }])
    expect(loadUsage(storage)).toEqual({
      'claude-haiku-5-5': { inputTokens: 200, cachedTokens: 10, cacheWriteTokens: 4, outputTokens: 40 },
    })
  })

  it.each(['{', 'null', '{"claude-haiku-5-5":{"inputTokens":"9","outputTokens":-1}}'])('survives a bad entry %s', (raw) => {
    const storage = memory()
    storage.setItem(USAGE_KEY, raw)
    expect(loadUsage(storage)['claude-haiku-5-5']?.inputTokens ?? 0).toBe(0)
  })
})
