// Which model does what, what it costs and the limits of each call (design
// section 13.1, plan section 2.5). Ids and prices change: check them again
// before trusting the date below.

import type { LlmRequest, LlmRole } from './client.ts'

export const PRICES_CHECKED = '2026-12-22'

export interface ModelInfo {
  id: string
  name: string
  /** US dollars per million tokens. Haiku costs five times more past 100,000 prompt tokens, far beyond a turn. */
  price: { input: number; cachedInput: number; cacheWrite: number; output: number }
  /** Estimated US dollars for a turn with this model narrating (design section 13.1). Not measured. */
  perTurn: number
  /** Whether the API can hand a refused request to another model. */
  fallback?: boolean
}

export const HAIKU: ModelInfo = {
  id: 'claude-haiku-5-5',
  name: 'Haiku 5.5',
  price: { input: 0.1, cachedInput: 0.01, cacheWrite: 0.125, output: 0.5 },
  perTurn: 0.001,
}

export const SONNET: ModelInfo = {
  id: 'claude-sonnet-5-6',
  name: 'Sonnet 5.6',
  price: { input: 2, cachedInput: 0.1, cacheWrite: 2.5, output: 10 },
  perTurn: 0.012,
  fallback: true,
}

export const OPUS: ModelInfo = {
  id: 'claude-opus-5-6',
  name: 'Opus 5.6',
  price: { input: 4, cachedInput: 0.2, cacheWrite: 5, output: 20 },
  perTurn: 0.024,
  fallback: true,
}

export const UNDERSTAND_MODEL = HAIKU
export const EXTRACT_MODEL = HAIKU
/** The narrator is a setting. */
export const NARRATOR_MODELS: readonly ModelInfo[] = [HAIKU, SONNET, OPUS]
export const DEFAULT_NARRATOR = SONNET

export const CALL_LIMITS: Record<LlmRole, Pick<LlmRequest, 'maxTokens' | 'effort' | 'timeoutMs'>> = {
  understand: { maxTokens: 1024, effort: 'low', timeoutMs: 30_000 },
  narrate: { maxTokens: 2048, effort: 'low', timeoutMs: 30_000 },
  extract: { maxTokens: 1024, effort: 'low', timeoutMs: 30_000 },
}
