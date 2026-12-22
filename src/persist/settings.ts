// The player's settings, stored apart from the save. A missing or bad value
// falls back to the default, so settings can never stop the game. The API key
// is not a setting and has its own entry.

import type { KeyValue } from './save.ts'

export const SETTINGS_KEY = 'lokis-dream.settings.v1'

/** The models that may narrate (design section 13.1). */
export const NARRATOR_MODELS = ['claude-haiku-5-5', 'claude-sonnet-5-6', 'claude-opus-5-6'] as const
export type NarratorModel = (typeof NARRATOR_MODELS)[number]

export interface Settings {
  narrator: NarratorModel
}

export const DEFAULT_SETTINGS: Settings = { narrator: 'claude-sonnet-5-6' }

export function loadSettings(storage: KeyValue): Settings {
  try {
    const raw = JSON.parse(storage.getItem(SETTINGS_KEY) ?? 'null') as { narrator?: unknown } | null
    const narrator = NARRATOR_MODELS.find((model) => model === raw?.narrator)
    return { narrator: narrator ?? DEFAULT_SETTINGS.narrator }
  } catch {
    return { ...DEFAULT_SETTINGS }
  }
}

/** False when the browser would not store them. */
export function saveSettings(storage: KeyValue, settings: Settings): boolean {
  try {
    storage.setItem(SETTINGS_KEY, JSON.stringify(settings))
    return true
  } catch {
    return false
  }
}
