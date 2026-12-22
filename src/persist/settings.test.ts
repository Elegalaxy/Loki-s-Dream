import { describe, expect, it } from 'vitest'
import type { KeyValue } from './save.ts'
import { DEFAULT_SETTINGS, loadSettings, saveSettings, SETTINGS_KEY } from './settings.ts'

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
