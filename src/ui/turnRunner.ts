// One command through the engine, with template text for the turn it makes. It
// holds no state: the store hands in a session and keeps what comes back. An
// impossible or refused action leaves the session as it was.

import type { WorldContent } from '../content/index.ts'
import { renderTurn } from '../llm/template.ts'
import type { ProseEntry } from '../persist/save.ts'
import { applyCommand } from '../sim/commands.ts'
import type { Command, Danger, GameState, Intent, TurnResult } from '../sim/types.ts'
import { lockedReason } from './locks.ts'

export interface Session {
  state: GameState
  transcript: ProseEntry[]
}

export type Outcome =
  /** A turn, stat point or skill was applied. */
  | { kind: 'done'; session: Session; turn: TurnResult | null }
  | { kind: 'refused'; reason: string }
  /** Lethal free text: send it again as confirmed. */
  | { kind: 'confirm'; intent: Intent; chance: number; danger: Danger }

export function runCommand(content: WorldContent, session: Session, command: Command): Outcome {
  const { state, result } = applyCommand(session.state, content.world, command)
  if (!result.ok) {
    if (result.needsConfirm && command.type === 'intent') return { kind: 'confirm', intent: command.intent, ...result.needsConfirm }
    return { kind: 'refused', reason: lockedReason(content, state, command, result.reason) ?? result.reason }
  }
  if (result.turn === null) return { kind: 'done', session: { state, transcript: session.transcript }, turn: null }
  const impossible = result.turn.facts.find((fact) => fact.kind === 'impossible')
  if (impossible) return { kind: 'refused', reason: impossible.reason }
  const text = renderTurn({ world: content.world, story: content.story, flags: state.flags }, result.turn)
  const transcript = [...session.transcript, { turn: result.turn.turn, text }]
  return { kind: 'done', session: { state, transcript }, turn: result.turn }
}
