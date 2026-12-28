// The player's settings and the running count of tokens used, stored apart from
// the save. A missing or bad value falls back to the default, so neither can
// stop the game. The API key is not a setting and has its own entry.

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

export const USAGE_KEY = 'lokis-dream.usage.v1'

export interface TokenTotals {
  inputTokens: number
  cachedTokens: number
  cacheWriteTokens: number
  outputTokens: number
}

/** Tokens used in this browser, by model id. */
export type UsageTotals = Partial<Record<NarratorModel, TokenTotals>>

const FIELDS = ['inputTokens', 'cachedTokens', 'cacheWriteTokens', 'outputTokens'] as const

const count = (value: unknown): number => (Number.isSafeInteger(value) && (value as number) > 0 ? (value as number) : 0)

export function loadUsage(storage: KeyValue): UsageTotals {
  const totals: UsageTotals = {}
  try {
    const raw = JSON.parse(storage.getItem(USAGE_KEY) ?? 'null') as Record<string, Record<string, unknown>> | null
    for (const model of NARRATOR_MODELS) {
      const found = raw?.[model]
      if (found) totals[model] = Object.fromEntries(FIELDS.map((field) => [field, count(found[field])])) as unknown as TokenTotals
    }
  } catch {
    // Start the count again.
  }
  return totals
}

/** Forgets the count. */
export function clearUsage(storage: KeyValue): void {
  try {
    storage.removeItem(USAGE_KEY)
  } catch {
    // It stays until the browser allows it.
  }
}

/** The new totals. They are returned even when the browser would not store them. */
export function addUsage(storage: KeyValue, calls: { model: string; usage: TokenTotals }[], totals = loadUsage(storage)): UsageTotals {
  const next: UsageTotals = { ...totals }
  for (const call of calls) {
    const model = NARRATOR_MODELS.find((id) => id === call.model)
    if (!model) continue
    const before = next[model]
    next[model] = Object.fromEntries(
      FIELDS.map((field) => [field, (before?.[field] ?? 0) + count(call.usage[field])]),
    ) as unknown as TokenTotals
  }
  try {
    storage.setItem(USAGE_KEY, JSON.stringify(next))
  } catch {
    // The count is only for the player's information.
  }
  return next
}
