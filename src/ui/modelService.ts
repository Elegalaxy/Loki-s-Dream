// The model as the screens see it: whether there is a key, which model narrates,
// what has been used, and the client built from the key. The key itself is in no
// snapshot and no log line.

import { createAnthropicClient } from '../llm/anthropic.ts'
import { ask, type CallUsage, type LlmClient, type LlmError } from '../llm/client.ts'
import { CALL_LIMITS, UNDERSTAND_MODEL } from '../llm/models.ts'
import { loadApiKey, removeApiKey, saveApiKey } from '../persist/apiKey.ts'
import { emptyStats, loadStats, saveStats, type PlaytestStats } from '../persist/playtest.ts'
import type { KeyValue } from '../persist/save.ts'
import { addUsage, clearUsage, loadSettings, loadUsage, saveSettings, type NarratorModel, type UsageTotals } from '../persist/settings.ts'
import { debugLog } from './debug.ts'
import { addCall, addTokens, addTurn, scrub } from './playtestReport.ts'
import type { ModelLink, TurnNote } from './store.ts'

export interface ModelSnapshot {
  hasKey: boolean
  narrator: NarratorModel
  usage: UsageTotals
  playtest: PlaytestStats
  /** The last thing done with the key, and how it went. */
  keyStatus: { kind: 'saved' | 'removed' | 'testing' | 'works' } | { kind: 'refused'; reason: string } | { kind: 'failed'; error: LlmError } | null
  /** What last went wrong with a call, until one works. */
  problem: LlmError | null
  /** A refused key or no credit: no more calls until the key is changed or passes a test. */
  off: boolean
}

export interface ModelService {
  getSnapshot(): ModelSnapshot
  subscribe(listener: () => void): () => void
  /** True when stored. */
  saveKey(entered: string): boolean
  removeKey(): void
  /** One very small call, to see that the key works. */
  test(): Promise<void>
  setNarrator(model: NarratorModel): void
  current: ModelLink['current']
  record: ModelLink['record']
  report: ModelLink['report']
  note: (turn: TurnNote) => void
  /** Forgets the token count and the playtest report. The key and settings stay. */
  resetReport(): void
}

const STOPS: readonly LlmError[] = ['auth', 'credit']
/** A reply that came out wrong is told on its turn, not as a standing problem. */
const PASSING: readonly LlmError[] = ['rateLimit', 'network', 'timeout']

export function createModelService(
  storage: KeyValue,
  makeClient: (key: string) => LlmClient = createAnthropicClient,
): ModelService {
  const listeners = new Set<() => void>()
  let key = loadApiKey(storage)
  let built: LlmClient | null = null
  /** Goes up when the key changes, so a late test result is dropped. */
  let version = 0
  let snapshot: ModelSnapshot = {
    hasKey: key !== null,
    narrator: loadSettings(storage).narrator,
    usage: loadUsage(storage),
    playtest: loadStats(storage),
    keyStatus: null,
    problem: null,
    off: false,
  }

  const set = (patch: Partial<ModelSnapshot>): void => {
    snapshot = { ...snapshot, ...patch }
    listeners.forEach((listener) => listener())
  }

  const changeKey = (next: string | null): void => {
    key = next
    built = null
    version += 1
  }

  const keep = (playtest: PlaytestStats): void => {
    saveStats(storage, playtest)
    set({ playtest })
  }

  /** Times every call and counts how it failed. One the player left is not counted. */
  const timed = (inner: LlmClient): LlmClient => ({
    async complete(request) {
      const started = performance.now()
      const counted = (error: LlmError | null): void => {
        if (!request.signal?.aborted) keep(addCall(snapshot.playtest, request.role, performance.now() - started, error))
      }
      try {
        const reply = await inner.complete(request)
        counted(reply.ok ? null : reply.error)
        return reply
      } catch (thrown) {
        counted('network')
        throw thrown
      }
    },
  })

  const client = (): LlmClient | null => (key === null ? null : (built ??= timed(makeClient(key))))

  const report = (error: LlmError | null): void => {
    if (error !== null && STOPS.includes(error)) return set({ problem: error, off: true })
    if (snapshot.off) return
    if (error === null) {
      if (snapshot.problem !== null) set({ problem: null })
    } else if (PASSING.includes(error)) set({ problem: error })
  }

  const record = (calls: CallUsage[]): void => {
    for (const { role, model, usage } of calls) debugLog('[llm]', role, model, usage)
    if (calls.length === 0) return
    set({ usage: addUsage(storage, calls, snapshot.usage) })
    keep(addTokens(snapshot.playtest, calls))
  }

  return {
    getSnapshot: () => snapshot,
    subscribe(listener) {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
    saveKey(entered) {
      const problem = saveApiKey(storage, entered)
      if (problem !== null) {
        set({ keyStatus: { kind: 'refused', reason: problem } })
        return false
      }
      changeKey(loadApiKey(storage))
      set({ hasKey: key !== null, keyStatus: { kind: 'saved' }, problem: null, off: false })
      return true
    },
    removeKey() {
      if (!removeApiKey(storage)) return set({ keyStatus: { kind: 'refused', reason: 'The browser would not remove the key.' } })
      changeKey(null)
      set({ hasKey: false, keyStatus: { kind: 'removed' }, problem: null, off: false })
    },
    async test() {
      const model = client()
      if (!model) return
      const asked = version
      set({ keyStatus: { kind: 'testing' } })
      const spent: CallUsage[] = []
      const started = performance.now()
      const reply = await ask(model, { role: 'understand', model: UNDERSTAND_MODEL.id, system: 'Answer with the word ok.', user: 'ok', ...CALL_LIMITS.understand }, spent)
      record(spent)
      debugLog('[llm]', 'test', reply.ok ? 'ok' : reply.error, `${Math.round(performance.now() - started)} ms`)
      if (asked !== version) return
      // An answer cut short still shows the key was accepted.
      if (reply.ok || reply.error === 'truncated') return set({ keyStatus: { kind: 'works' }, problem: null, off: false })
      report(reply.error)
      set({ keyStatus: { kind: 'failed', error: reply.error } })
    },
    setNarrator(narrator) {
      saveSettings(storage, { narrator })
      set({ narrator })
    },
    current: () => ({
      client: snapshot.off ? null : client(),
      off: snapshot.off ? snapshot.problem : null,
      narrator: snapshot.narrator,
    }),
    record,
    report,
    // The player may have pasted the key where the story words go.
    note: (turn) => keep(addTurn(snapshot.playtest, { ...turn, said: scrub(turn.said, key) })),
    resetReport() {
      clearUsage(storage)
      keep(emptyStats())
      set({ usage: {} })
    },
  }
}
