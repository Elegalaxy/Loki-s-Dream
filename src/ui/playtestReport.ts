// The playtest report: how calls and turns are counted, the numbers the settings
// screen shows and the plain text the player copies. It is built only from the
// counted numbers and the turn log. It is never given storage or headers, and
// anything that looks like a key in typed words is cut out.

import type { CallUsage, LlmError, LlmRole } from '../llm/client.ts'
import { NARRATOR_MODELS } from '../llm/models.ts'
import { LATENCY_SAMPLES, LOG_TURNS, type PlaytestStats, type TurnLog } from '../persist/playtest.ts'
import type { TokenTotals, UsageTotals } from '../persist/settings.ts'
import type { TurnNote } from './store.ts'

export const ROLES: readonly { id: LlmRole; name: string }[] = [
  { id: 'understand', name: 'Reading' },
  { id: 'narrate', name: 'Story' },
  { id: 'extract', name: 'Check' },
]

const number = new Intl.NumberFormat('en-US')
export const whole = (value: number): string => number.format(value)
export const dollars = (amount: number): string => `$${amount.toFixed(amount < 1 ? 4 : 2)}`
export const seconds = (ms: number | null): string => (ms === null ? '–' : `${(ms / 1000).toFixed(1)} s`)
export const percent = (share: number | null): string => (share === null ? '–' : `${Math.round(share * 100)}%`)

export function scrub(words: string, key: string | null): string {
  const cleaned = key ? words.replaceAll(key, '[key removed]') : words
  return cleaned.replace(/sk-ant-[\w-]+/g, '[key removed]')
}

// --- Counting ----------------------------------------------------------------

const bump = (counts: Record<string, number>, name: string): Record<string, number> =>
  ({ ...counts, [name]: (counts[name] ?? 0) + 1 })

export function addCall(stats: PlaytestStats, role: LlmRole, ms: number, error: LlmError | null): PlaytestStats {
  const before = stats.roles[role] ?? { calls: 0, worstMs: 0, recentMs: [] }
  const took = Math.round(ms)
  const next = {
    calls: before.calls + 1,
    worstMs: Math.max(before.worstMs, took),
    recentMs: [...before.recentMs, took].slice(-LATENCY_SAMPLES),
  }
  return { ...stats, roles: { ...stats.roles, [role]: next }, errors: error ? bump(stats.errors, error) : stats.errors }
}

const NONE: TokenTotals = { inputTokens: 0, cachedTokens: 0, cacheWriteTokens: 0, outputTokens: 0 }

const sum = (a: TokenTotals, b: TokenTotals): TokenTotals => ({
  inputTokens: a.inputTokens + b.inputTokens,
  cachedTokens: a.cachedTokens + b.cachedTokens,
  cacheWriteTokens: a.cacheWriteTokens + b.cacheWriteTokens,
  outputTokens: a.outputTokens + b.outputTokens,
})

export function addTokens(stats: PlaytestStats, calls: CallUsage[]): PlaytestStats {
  const tokens = { ...stats.tokens }
  for (const { role, model, usage } of calls) tokens[`${role}|${model}`] = sum(tokens[`${role}|${model}`] ?? NONE, usage)
  return { ...stats, tokens }
}

function verdict(narration: TurnNote['narration']): string {
  if (narration === null) return 'plain line: narrating failed'
  const { path, violations, error, extraction } = narration
  const why = [...new Set(violations.map(({ kind }) => kind))].join(', ')
  const rejected = why && `rejected: ${why}`
  const shown =
    path === 'pass' ? 'passed'
    : path === 'retryPass' ? ['passed on retry', rejected].filter(Boolean).join(', ')
    : ['plain line', error && `error: ${error}`, rejected].filter(Boolean).join(', ')
  return extraction === 'failed' ? `${shown}, second check failed` : shown
}

export function addTurn(stats: PlaytestStats, note: TurnNote): PlaytestStats {
  const { narration, ...said } = note
  const plain = narration === null || narration.path === 'template'
  const failed = narration === null || narration.error !== undefined
  const entry: TurnLog = { ...said, readMs: said.readMs === null ? null : Math.round(said.readMs), storyMs: Math.round(said.storyMs), verdict: verdict(narration) }
  return {
    ...stats,
    turns: stats.turns + 1,
    rejectedTurns: stats.rejectedTurns + (narration?.violations.length ? 1 : 0),
    retried: stats.retried + (narration?.path === 'retryPass' ? 1 : 0),
    plainRejected: stats.plainRejected + (plain && !failed ? 1 : 0),
    plainError: stats.plainError + (plain && failed ? 1 : 0),
    checkFailed: stats.checkFailed + (narration?.extraction === 'failed' ? 1 : 0),
    violations: (narration?.violations ?? []).reduce((counts, { kind }) => bump(counts, kind), stats.violations),
    log: [...stats.log, entry].slice(-LOG_TURNS),
  }
}

// --- Numbers -----------------------------------------------------------------

export function costOf(modelId: string, used: TokenTotals): number {
  const price = NARRATOR_MODELS.find(({ id }) => id === modelId)?.price
  if (!price) return 0
  return (
    (used.inputTokens * price.input +
      used.cachedTokens * price.cachedInput +
      used.cacheWriteTokens * price.cacheWrite +
      used.outputTokens * price.output) /
    1_000_000
  )
}

export const usageCost = (usage: UsageTotals): number =>
  Object.entries(usage).reduce((total, [model, used]) => total + costOf(model, used), 0)

/** The share of all input that was read from the cache, or null with no input. */
function hitRate({ inputTokens, cachedTokens, cacheWriteTokens }: TokenTotals): number | null {
  const all = inputTokens + cachedTokens + cacheWriteTokens
  return all === 0 ? null : cachedTokens / all
}

function median(samples: number[]): number | null {
  if (samples.length === 0) return null
  const sorted = [...samples].sort((a, b) => a - b)
  const middle = Math.floor(sorted.length / 2)
  return sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2
}

export function summarize(stats: PlaytestStats) {
  const roles = ROLES.map(({ id, name }) => {
    const mine = Object.entries(stats.tokens).filter(([key]) => key.startsWith(`${id}|`))
    const tokens = mine.reduce((total, [, used]) => sum(total, used), NONE)
    const calls = stats.roles[id]
    return {
      name,
      calls: calls?.calls ?? 0,
      tokens,
      hitRate: hitRate(tokens),
      cost: mine.reduce((total, [key, used]) => total + costOf(key.slice(id.length + 1), used), 0),
      medianMs: median(calls?.recentMs ?? []),
      worstMs: calls ? calls.worstMs : null,
    }
  })
  const cost = roles.reduce((total, role) => total + role.cost, 0)
  const every = Object.values(stats.roles)
  return {
    empty: every.length === 0 && stats.turns === 0 && Object.keys(stats.tokens).length === 0,
    roles,
    cost,
    costPerTurn: stats.turns === 0 ? null : cost / stats.turns,
    hitRate: hitRate(roles.reduce((total, role) => sum(total, role.tokens), NONE)),
    medianMs: median(every.flatMap((role) => role.recentMs)),
    worstMs: every.length === 0 ? null : Math.max(...every.map((role) => role.worstMs)),
  }
}

// --- Plain text --------------------------------------------------------------

const counts = (found: Record<string, number>): string =>
  Object.entries(found).map(([name, times]) => `${name} ${times}`).join(', ') || 'none'

const tokenLine = (used: TokenTotals): string =>
  `in ${whole(used.inputTokens)}, out ${whole(used.outputTokens)}, cache read ${whole(used.cachedTokens)}, cache write ${whole(used.cacheWriteTokens)}`

function logLine({ world, turn, said, typed, read, verdict: check, readMs, storyMs }: TurnLog): string {
  return [
    `${world} turn ${turn}`,
    `${typed ? 'typed' : 'chose'} ${JSON.stringify(said)}`,
    read && `read: ${read}`,
    check,
    [readMs !== null && `read ${seconds(readMs)}`, `story ${seconds(storyMs)}`].filter(Boolean).join(', '),
  ].filter(Boolean).join(' | ')
}

export function reportText(stats: PlaytestStats, usage: UsageTotals, narrator: string): string {
  const found = summarize(stats)
  const lines = [
    "Loki's Dream playtest report",
    `Narrator: ${NARRATOR_MODELS.find(({ id }) => id === narrator)?.name ?? narrator}`,
    `Turns with a model: ${stats.turns}`,
    `Estimated cost: ${dollars(found.cost)} (${found.costPerTurn === null ? '–' : dollars(found.costPerTurn)} a turn)`,
    `Estimated cost of all tokens counted in this browser: ${dollars(usageCost(usage))}`,
    `Cache hit rate: ${percent(found.hitRate)}`,
    `Response time: median ${seconds(found.medianMs)}, worst ${seconds(found.worstMs)}`,
    '',
    'BY ROLE',
    ...found.roles.map((role) =>
      `${role.name}: calls ${role.calls}, ${tokenLine(role.tokens)}, hit rate ${percent(role.hitRate)}, ${dollars(role.cost)}, median ${seconds(role.medianMs)}, worst ${seconds(role.worstMs)}`),
    '',
    'STORY CHECK',
    `Turns with a rejected passage: ${stats.rejectedTurns}`,
    `Passed on retry: ${stats.retried}`,
    `Plain line after rejection: ${stats.plainRejected}`,
    `Plain line after a failed call: ${stats.plainError}`,
    `Second check failed: ${stats.checkFailed}`,
    `Rejection reasons: ${counts(stats.violations)}`,
    `API errors: ${counts(stats.errors)}`,
    '',
    `LAST ${LOG_TURNS} TURNS`,
    ...(stats.log.length ? stats.log.map(logLine) : ['none']),
  ]
  return scrub(lines.join('\n'), null)
}
