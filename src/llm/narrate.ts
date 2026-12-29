// A turn's facts to prose, checked before it is shown (design sections 4 and
// 13, plan section 2.4). The narrator gets the world bible as fixed system text
// and, as user text, the history, the scene and what the engine did. The
// player's own words are never sent.
//
// Prose that fails a check is asked for once more with the reason. After that,
// or when the call fails, the template text is shown. If only the list of facts
// fails, prose that passed the keyword pass is accepted. Nothing here changes
// the state.

import type { WorldContent } from '../content/index.ts'
import { buildSummary } from '../sim/history.ts'
import { nameOf } from '../sim/labels.ts'
import type { GameState, TurnResult } from '../sim/types.ts'
import { checkKeywords, compareFacts, type CheckContext, type Violation } from './check.ts'
import { ask, type CallUsage, type LlmClient, type LlmError, type LlmRequest } from './client.ts'
import { extractRequest, parseFacts } from './extract.ts'
import { CALL_LIMITS, DEFAULT_NARRATOR } from './models.ts'
import { renderTurn } from './template.ts'

/** Design section 13.2: how many turns of prose the narrator sees. */
export const RECENT_PROSE_TURNS = 3

export interface NarrationInput {
  content: WorldContent
  /** The state before and after the turn. */
  before: GameState
  after: GameState
  turn: TurnResult
  /** Prose of earlier turns, oldest first. */
  history: readonly string[]
}

export interface Narration {
  text: string
  /** `pass` and `retryPass` show model prose; `template` and `noKey` the plain account. */
  path: 'pass' | 'retryPass' | 'template' | 'noKey'
  /** Whether the shown or last rejected prose went through the second pass. */
  extraction: 'ran' | 'failed' | 'skipped'
  /** Everything rejected, over both attempts. */
  violations: Violation[]
  /** Why a call gave no prose. */
  error?: LlmError
  usage: CallUsage[]
}

export const narrateSystem = (bible: string): string =>
  `You narrate one turn of a text adventure. The facts given for the turn are everything that happens. Answer with the passage only, with no title, list or comment.

${bible}`

/** The last few passages, the authored opening being the first of the story. */
const recent = ({ content, history }: NarrationInput): string[] =>
  [content.story.opening, ...history].slice(-RECENT_PROSE_TURNS)

/** The plain account of the turn, without the experience the screen shows by itself. */
function account({ content, after, turn }: NarrationInput): string {
  const facts = turn.facts.filter((fact) => fact.kind !== 'xp' && fact.kind !== 'levelUp')
  return renderTurn({ world: content.world, story: content.story, flags: after.flags }, { ...turn, facts })
}

function userText(input: NarrationInput, summary: string, passages: readonly string[], facts: string): string {
  const { content: { world }, after } = input
  const { scene, player } = after
  const list = (ids: string[]): string => ids.map((id) => nameOf(world, id) ?? id).join(', ') || 'none'
  return [
    'WHAT HAS HAPPENED SO FAR',
    summary || 'Nothing yet.',
    '',
    'THE LAST PASSAGES',
    passages.join('\n\n'),
    '',
    'WHERE YOU ARE NOW',
    `Place: ${list([scene.locationId])}`,
    `People here: ${list(scene.npcs)}`,
    `Creatures here: ${list(scene.enemies.map((enemy) => enemy.id))}`,
    `Lying here: ${list(scene.items)}`,
    `Ways on: ${list(scene.exits)}`,
    `You carry: ${list(player.items)}`,
    '',
    'FACTS OF THIS TURN',
    facts,
  ].join('\n')
}

export function narrateRequest(input: NarrationInput, model: string, rejected: Violation[]): LlmRequest {
  const summary = buildSummary(input.after, input.content.world)
  let user = userText(input, summary, recent(input), account(input))
  if (rejected.length > 0) {
    user += `\n\nYour last passage was rejected: ${rejected.map((violation) => violation.detail).join('; ')}. Write it again without that.`
  }
  return { role: 'narrate', model, system: narrateSystem(input.content.bible), user, ...CALL_LIMITS.narrate }
}

export async function narrateTurn(
  client: LlmClient | null,
  input: NarrationInput,
  options: { model?: string; signal?: AbortSignal } = {},
): Promise<Narration> {
  const usage: CallUsage[] = []
  const violations: Violation[] = []
  let extraction: Narration['extraction'] = 'skipped'
  const plain = (path: 'template' | 'noKey', error?: LlmError): Narration => {
    const { content, after, turn } = input
    const text = renderTurn({ world: content.world, story: content.story, flags: after.flags }, turn)
    return { text, path, extraction, violations, error, usage }
  }
  if (client === null) return plain('noKey')

  const { model = DEFAULT_NARRATOR.id, signal } = options
  const context: CheckContext = {
    ...input,
    told: [account(input), buildSummary(input.after, input.content.world), ...recent(input)],
    account: account(input),
  }
  let rejected: Violation[] = []
  let error: LlmError | undefined
  for (let attempt = 0; attempt < 2; attempt += 1) {
    const reply = await ask(client, { ...narrateRequest(input, model, rejected), signal }, usage)
    if (!reply.ok) {
      error = reply.error
      // Only a reply that came out wrong is worth asking for again.
      if (error !== 'truncated' && error !== 'badOutput') break
      continue
    }
    error = undefined
    const prose = reply.text.trim()
    rejected = checkKeywords(prose, context)
    extraction = 'skipped'
    if (rejected.length === 0) {
      const listed = await ask(client, { ...extractRequest(prose, input.content.story.words.background), signal }, usage)
      const facts = listed.ok ? parseFacts(listed.text) : null
      extraction = facts === null ? 'failed' : 'ran'
      rejected = facts === null ? [] : compareFacts(facts, context)
    }
    if (rejected.length === 0) {
      return { text: prose, path: attempt === 0 ? 'pass' : 'retryPass', extraction, violations, usage }
    }
    violations.push(...rejected)
  }
  return plain('template', error)
}
