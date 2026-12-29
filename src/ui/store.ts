// The game as the screens see it: one snapshot, replaced on every change. The
// only place that joins the engine, the text, the model and the save. Each world
// has its own save, written after every change. One that does not load is never
// written over unless the player has said to replace it.
//
// With a model (plan section 2.4) free text is first read, and nothing else is
// taken until it has been. A turn is then applied at once and shows as being
// written; its prose replaces the plain account when it arrives. Turns are
// narrated one at a time, in order, and prose attaches to its own turn number.
// Leaving the game drops whatever has not arrived. Without a model the game is
// the same with its plain text.

import type { WorldContent } from '../content/index.ts'
import type { CallUsage, LlmClient, LlmError } from '../llm/client.ts'
import { matchIntent } from '../llm/matcher.ts'
import { narrateTurn, type Narration } from '../llm/narrate.ts'
import { understand } from '../llm/understand.ts'
import { loadLastWorld, loadSave, writeLastWorld, writeSave, type KeyValue, type LoadResult, type PlainReason, type ProseEntry } from '../persist/save.ts'
import { FREE_TEXT_MAX } from '../sim/constants.ts'
import { createGame } from '../sim/game.ts'
import { refreshScene } from '../sim/scene.ts'
import type { Command, Danger, GameState, Intent, Stat, TurnResult } from '../sim/types.ts'
import { debugLog } from './debug.ts'
import { runCommand, type Session } from './turnRunner.ts'

export const TEXT_LIMIT = FREE_TEXT_MAX

/** What the store needs from the model. */
export interface ModelLink {
  /** `client` is null with no key, or while `off` says why it cannot be used. */
  current(): { client: LlmClient | null; off: LlmError | null; narrator?: string }
  record(calls: CallUsage[]): void
  /** How the last call went; null when it worked. */
  report(error: LlmError | null): void
  /** A turn that was taken with a model, for the playtest report. */
  note?(turn: TurnNote): void
}

/** What the player did to take a turn. */
interface Said {
  said: string
  typed: boolean
  read: string | null
  readMs: number | null
}

export interface TurnNote extends Said {
  world: string
  turn: number
  storyMs: number
  /** Null when narrating threw. */
  narration: Pick<Narration, 'path' | 'violations' | 'extraction' | 'error'> | null
}

const NO_MODEL: ModelLink = { current: () => ({ client: null, off: null }), record: () => {}, report: () => {} }

interface Job {
  content: WorldContent
  before: GameState
  after: GameState
  turn: TurnResult
  /** Aborted when the game it belongs to has been left. */
  signal: AbortSignal
  said: Said
}

export interface Snapshot {
  /** The world of the game in play, or the last one played. */
  content: WorldContent
  /** Null on the start screen. */
  session: Session | null
  /** What is in each world's save slot, by world id, read when the start screen is shown. */
  saved: Record<string, LoadResult | null>
  /** Why the last action did nothing. */
  /** The world continued or started last, if any. */
  lastWorld: string | null
  notice: string | null
  /** Why the game is not being saved. */
  saveProblem: string | null
  pending: { intent: Intent; chance: number; danger: Danger } | null
  /** The player's words while the model reads them. */
  reading: string | null
  /** Turns whose prose is still coming. */
  writing: number[]
}

export interface Store {
  getSnapshot(): Snapshot
  subscribe(listener: () => void): () => void
  continueGame(worldId: string): void
  /** `replace` overwrites a save that does not load; ask the player first. */
  newGame(worldId: string, stats: Record<Stat, number>, replace: boolean): void
  send(command: Command): void
  sendText(text: string): void
  confirm(): void
  cancel(): void
  /** Stop waiting for the words to be read; nothing happens. */
  cancelReading(): void
  toStart(): void
}

const NO_STORAGE: KeyValue = {
  getItem: () => {
    throw new Error('no storage')
  },
  setItem: () => {
    throw new Error('no storage')
  },
  removeItem: () => {},
}

/** `worlds` is what the player can pick from; the first is the default. */
export function createStore(
  worlds: WorldContent[],
  storage: KeyValue | null,
  newSeed: () => string,
  model: ModelLink = NO_MODEL,
): Store {
  const slot = storage ?? NO_STORAGE
  const listeners = new Set<() => void>()
  const worldOf = (worldId: string): WorldContent | undefined => worlds.find(({ world }) => world.id === worldId)
  const start = (content: WorldContent): Snapshot => ({
    content,
    session: null,
    saved: Object.fromEntries(worlds.map(({ world }) => [world.id, loadSave(slot, world)])),
    lastWorld: loadLastWorld(slot),
    notice: null,
    saveProblem: null,
    pending: null,
    reading: null,
    writing: [],
  })
  let snapshot = start(worlds[0])

  /** The game in play: its narrations, in turn, and the reading under way. */
  let run = new AbortController()
  let queue = Promise.resolve()
  let reader: AbortController | null = null
  /** Typed words waiting on the question whether to do a lethal thing. */
  let asked: Said | null = null

  const set = (patch: Partial<Snapshot>): void => {
    snapshot = { ...snapshot, ...patch }
    listeners.forEach((listener) => listener())
  }

  const stopReading = (): void => {
    reader?.abort()
    reader = null
  }

  const stop = (): void => {
    stopReading()
    run.abort()
    run = new AbortController()
    queue = Promise.resolve()
  }

  const write = (session: Session, replace = false): string | null => {
    const written = writeSave(slot, snapshot.content.world, session.state, session.transcript, replace)
    if (!written.ok) debugLog('[save]', written.reason)
    return written.ok ? null : written.reason
  }

  const save = (session: Session, replace = false, writing = snapshot.writing): void => {
    set({ session, notice: null, pending: null, writing, saveProblem: write(session, replace) })
  }

  /** Puts what came of a narration on its own turn, leaving the screen's questions alone. */
  const settle = (turn: number, change: (entry: ProseEntry) => ProseEntry): void => {
    const { session } = snapshot
    if (!session) return
    const next = { ...session, transcript: session.transcript.map((entry) => (entry.turn === turn ? change(entry) : entry)) }
    set({ session: next, writing: snapshot.writing.filter((other) => other !== turn), saveProblem: write(next) })
  }

  const narrate = async ({ content, before, after, turn, signal, said }: Job): Promise<void> => {
    if (signal.aborted) return
    const { client, off, narrator } = model.current()
    let prose: string | null = null
    let plain: PlainReason | null = off
    if (client) {
      const history = (snapshot.session?.transcript ?? []).filter((entry) => entry.turn < turn.turn).map((entry) => entry.text)
      const started = performance.now()
      const note = (narration: TurnNote['narration']): void =>
        model.note?.({ ...said, world: content.world.name, turn: turn.turn, storyMs: performance.now() - started, narration })
      try {
        const narration = await narrateTurn(client, { content, before, after, turn, history }, { model: narrator, signal })
        model.record(narration.usage)
        if (signal.aborted) return
        note(narration)
        debugLog('[llm]', 'narrate', turn.turn, narration.path, narration.error ?? '', narration.violations)
        if (narration.path === 'pass' || narration.path === 'retryPass') {
          prose = narration.text
          plain = null
          model.report(null)
        } else {
          plain = narration.error ?? 'rejected'
          if (narration.error) model.report(narration.error)
        }
      } catch {
        if (signal.aborted) return
        note(null)
        plain = 'badOutput'
      }
    }
    settle(turn.turn, (entry) => ({ turn: entry.turn, text: prose ?? entry.text, ...(plain && { plain }) }))
  }

  const apply = (command: Command, typed: Said | null = null): void => {
    const { session, content } = snapshot
    if (!session) return
    const chosen = command.type === 'choose' ? session.state.scene.options.find((option) => option.id === command.optionId) : undefined
    const label = chosen?.label ?? (command.type === 'intent' ? [command.intent.action, command.intent.target].filter(Boolean).join(' ') : command.type)
    const said: Said = typed ?? { said: label, typed: false, read: null, readMs: null }
    asked = null
    const outcome = runCommand(content, session, command)
    debugLog('[store]', command.type, outcome.kind)
    if (outcome.kind === 'refused') return set({ notice: outcome.reason, pending: null })
    if (outcome.kind === 'confirm') {
      asked = typed
      return set({ notice: null, pending: { intent: outcome.intent, chance: outcome.chance, danger: outcome.danger } })
    }
    const { turn } = outcome
    if (turn === null) return save(outcome.session)
    const { client, off } = model.current()
    const plain: PlainReason | null = client ? 'waiting' : off
    const transcript = plain
      ? outcome.session.transcript.map((entry) => (entry.turn === turn.turn ? { ...entry, plain } : entry))
      : outcome.session.transcript
    const next = { ...outcome.session, transcript }
    save(next, false, client ? [...snapshot.writing, turn.turn] : snapshot.writing)
    if (!client) return
    const job: Job = { content, before: session.state, after: next.state, turn, signal: run.signal, said }
    queue = queue.then(() => narrate(job))
  }

  const send = (command: Command): void => {
    if (snapshot.reading === null) apply(command)
  }

  const read = async (client: LlmClient, state: GameState, words: string): Promise<void> => {
    const { content } = snapshot
    const mine = new AbortController()
    reader = mine
    set({ reading: words, notice: null })
    let intent: Intent
    let how: string
    const started = performance.now()
    try {
      const found = await understand(client, content.world, state, words, mine.signal)
      model.record(found.usage)
      if (mine.signal.aborted) return
      debugLog('[llm]', 'understand', found.source, found.reason ?? '')
      model.report(found.reason === undefined || found.reason === 'invalid' || found.reason === 'lowConfidence' ? null : found.reason)
      intent = found.intent
      how = found.reason ? `${found.source} (${found.reason})` : found.source
    } catch {
      if (mine.signal.aborted) return
      intent = matchIntent(words, state, content.world)
      how = 'matcher (failed)'
    }
    reader = null
    set({ reading: null })
    apply({ type: 'intent', intent, confirmed: false }, { said: words, typed: true, read: how, readMs: performance.now() - started })
  }

  return {
    getSnapshot: () => snapshot,
    subscribe(listener) {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
    continueGame(worldId) {
      const content = worldOf(worldId)
      const saved = snapshot.saved[worldId]
      if (!content || !saved?.ok) return
      writeLastWorld(slot, worldId)
      // The rules may have changed since it was saved.
      set({ content, session: { state: refreshScene(saved.state, content.world), transcript: saved.transcript } })
    },
    newGame(worldId, stats, replace) {
      const content = worldOf(worldId)
      if (!content) return
      const existing = loadSave(slot, content.world)
      if (existing && !existing.ok && !replace) return set({ saved: { ...snapshot.saved, [worldId]: existing } })
      const made = createGame(content.world, newSeed(), stats)
      if (!made.ok) return set({ notice: made.reason })
      stop()
      writeLastWorld(slot, worldId)
      set({ content, reading: null })
      save({ state: made.state, transcript: [] }, replace, [])
    },
    send,
    sendText(text) {
      const { content, session, reading } = snapshot
      const words = text.trim().slice(0, TEXT_LIMIT)
      if (!session || session.state.phase !== 'play' || words === '' || reading !== null) return
      const { client } = model.current()
      if (client) void read(client, session.state, words)
      else apply({ type: 'intent', intent: matchIntent(words, session.state, content.world), confirmed: false }, { said: words, typed: true, read: 'matcher', readMs: null })
    },
    confirm() {
      const { pending, reading } = snapshot
      if (pending && reading === null) apply({ type: 'intent', intent: pending.intent, confirmed: true }, asked)
    },
    cancel: () => set({ pending: null }),
    cancelReading() {
      stopReading()
      set({ reading: null })
    },
    toStart() {
      stop()
      set(start(snapshot.content))
    },
  }
}
