// What the model calls and turns of this browser did, for the playtest report:
// counts, tokens by role and model, response times and the last few turns. Its
// own entry, beside the usage count, which it does not change. A missing or bad
// value starts again, and no key is ever given to it.

import type { KeyValue } from './save.ts'
import type { TokenTotals } from './settings.ts'

export const PLAYTEST_KEY = 'lokis-dream.playtest.v1'

/** How many turns the log keeps. */
export const LOG_TURNS = 20
/** How many response times are kept for each role, for the median. */
export const LATENCY_SAMPLES = 200

export interface RoleCalls {
  calls: number
  /** The slowest ever, which the kept samples may no longer hold. */
  worstMs: number
  recentMs: number[]
}

export interface TurnLog {
  world: string
  turn: number
  /** The typed words or the label of the choice. */
  said: string
  typed: boolean
  /** How typed words were read; null for a choice. */
  read: string | null
  /** What the story check decided. */
  verdict: string
  readMs: number | null
  storyMs: number
}

export interface PlaytestStats {
  /** Turns taken with a model. */
  turns: number
  /** Turns where the story check rejected at least one passage. */
  rejectedTurns: number
  /** Turns whose second passage was shown. */
  retried: number
  /** Turns shown as plain text because the check rejected the prose. */
  plainRejected: number
  /** Turns shown as plain text because a call failed. */
  plainError: number
  /** Passages accepted without the second pass, which failed. */
  checkFailed: number
  /** Rejection reasons, by category. */
  violations: Record<string, number>
  /** Failed calls, by type. */
  errors: Record<string, number>
  roles: Record<string, RoleCalls>
  /** Tokens by `role|model`. */
  tokens: Record<string, TokenTotals>
  /** Oldest first. */
  log: TurnLog[]
}

export const emptyStats = (): PlaytestStats => ({
  turns: 0,
  rejectedTurns: 0,
  retried: 0,
  plainRejected: 0,
  plainError: 0,
  checkFailed: 0,
  violations: {},
  errors: {},
  roles: {},
  tokens: {},
  log: [],
})

const count = (value: unknown): number => (typeof value === 'number' && Number.isFinite(value) && value > 0 ? value : 0)
const text = (value: unknown): string => (typeof value === 'string' ? value : '')
const record = (value: unknown): Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value) ? (value as Record<string, unknown>) : {}
const list = (value: unknown): unknown[] => (Array.isArray(value) ? value : [])

const map = <T>(value: unknown, read: (found: unknown) => T): Record<string, T> =>
  Object.fromEntries(Object.entries(record(value)).map(([key, found]) => [key, read(found)]))

function roleCalls(value: unknown): RoleCalls {
  const raw = record(value)
  return { calls: count(raw.calls), worstMs: count(raw.worstMs), recentMs: list(raw.recentMs).map(count).slice(-LATENCY_SAMPLES) }
}

function tokenTotals(value: unknown): TokenTotals {
  const raw = record(value)
  return {
    inputTokens: count(raw.inputTokens),
    cachedTokens: count(raw.cachedTokens),
    cacheWriteTokens: count(raw.cacheWriteTokens),
    outputTokens: count(raw.outputTokens),
  }
}

function turnLog(value: unknown): TurnLog {
  const raw = record(value)
  return {
    world: text(raw.world),
    turn: count(raw.turn),
    said: text(raw.said),
    typed: raw.typed === true,
    read: typeof raw.read === 'string' ? raw.read : null,
    verdict: text(raw.verdict),
    readMs: typeof raw.readMs === 'number' ? count(raw.readMs) : null,
    storyMs: count(raw.storyMs),
  }
}

export function loadStats(storage: KeyValue): PlaytestStats {
  try {
    const raw = record(JSON.parse(storage.getItem(PLAYTEST_KEY) ?? 'null'))
    return {
      turns: count(raw.turns),
      rejectedTurns: count(raw.rejectedTurns),
      retried: count(raw.retried),
      plainRejected: count(raw.plainRejected),
      plainError: count(raw.plainError),
      checkFailed: count(raw.checkFailed),
      violations: map(raw.violations, count),
      errors: map(raw.errors, count),
      roles: map(raw.roles, roleCalls),
      tokens: map(raw.tokens, tokenTotals),
      log: list(raw.log).map(turnLog).slice(-LOG_TURNS),
    }
  } catch {
    return emptyStats()
  }
}

/** The report is only for the player's information, so a refused write is let go. */
export function saveStats(storage: KeyValue, stats: PlaytestStats): void {
  try {
    storage.setItem(PLAYTEST_KEY, JSON.stringify(stats))
  } catch {
    // Kept in memory until the page is left.
  }
}
