// The game as the screens see it: one snapshot, replaced on every change. The
// only place that joins the engine, the text and the save. The save is written
// after every change. One that does not load is never written over unless the
// player has said to replace it.

import type { WorldContent } from '../content/index.ts'
import { matchIntent } from '../llm/matcher.ts'
import { loadSave, writeSave, type KeyValue, type LoadResult } from '../persist/save.ts'
import { FREE_TEXT_MAX } from '../sim/constants.ts'
import { createGame } from '../sim/game.ts'
import type { Command, Danger, Intent, Stat } from '../sim/types.ts'
import { debugLog } from './debug.ts'
import { runCommand, type Session } from './turnRunner.ts'

export const TEXT_LIMIT = FREE_TEXT_MAX

export interface Snapshot {
  /** Null on the start screen. */
  session: Session | null
  /** What is in the save slot, read when the start screen is shown. */
  saved: LoadResult | null
  /** Why the last action did nothing. */
  notice: string | null
  /** Why the game is not being saved. */
  saveProblem: string | null
  pending: { intent: Intent; chance: number; danger: Danger } | null
}

export interface Store {
  getSnapshot(): Snapshot
  subscribe(listener: () => void): () => void
  continueGame(): void
  /** `replace` overwrites a save that does not load; ask the player first. */
  newGame(stats: Record<Stat, number>, replace: boolean): void
  send(command: Command): void
  sendText(text: string): void
  confirm(): void
  cancel(): void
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

export function createStore(content: WorldContent, storage: KeyValue | null, newSeed: () => string): Store {
  const slot = storage ?? NO_STORAGE
  const listeners = new Set<() => void>()
  const start = (): Snapshot =>
    ({ session: null, saved: loadSave(slot, content.world), notice: null, saveProblem: null, pending: null })
  let snapshot = start()

  const set = (patch: Partial<Snapshot>): void => {
    snapshot = { ...snapshot, ...patch }
    listeners.forEach((listener) => listener())
  }

  const save = (session: Session, replace = false): void => {
    const written = writeSave(slot, content.world, session.state, session.transcript, replace)
    if (!written.ok) debugLog('[save]', written.reason)
    set({ session, notice: null, pending: null, saveProblem: written.ok ? null : written.reason })
  }

  const send = (command: Command): void => {
    if (!snapshot.session) return
    const outcome = runCommand(content, snapshot.session, command)
    debugLog('[store]', command.type, outcome.kind)
    if (outcome.kind === 'done') save(outcome.session)
    else if (outcome.kind === 'refused') set({ notice: outcome.reason, pending: null })
    else set({ notice: null, pending: { intent: outcome.intent, chance: outcome.chance, danger: outcome.danger } })
  }

  return {
    getSnapshot: () => snapshot,
    subscribe(listener) {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
    continueGame() {
      const { saved } = snapshot
      if (saved?.ok) set({ session: { state: saved.state, transcript: saved.transcript } })
    },
    newGame(stats, replace) {
      const existing = loadSave(slot, content.world)
      if (existing && !existing.ok && !replace) return set({ saved: existing })
      const made = createGame(content.world, newSeed(), stats)
      if (!made.ok) return set({ notice: made.reason })
      save({ state: made.state, transcript: [] }, replace)
    },
    send,
    sendText(text) {
      const { session } = snapshot
      const words = text.trim().slice(0, TEXT_LIMIT)
      if (!session || words === '') return
      send({ type: 'intent', intent: matchIntent(words, session.state, content.world), confirmed: false })
    },
    confirm() {
      if (snapshot.pending) send({ type: 'intent', intent: snapshot.pending.intent, confirmed: true })
    },
    cancel: () => set({ pending: null }),
    toStart: () => set(start()),
  }
}
