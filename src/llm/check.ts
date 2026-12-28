// Whether prose says only what the engine did (design section 4.2). Code decides
// in both passes.
//
// The keyword pass rejects a known name that the scene, the result and the
// recent history do not hold, and a death or survival that goes against the
// result. It matches names, a person's first or last name and creature aliases.
// Place and item aliases such as "well", "line" or "key" are ordinary words, so
// they are left to the second pass. A capitalised name must be capitalised in
// the prose: "steps" are not the Steps.
//
// The second pass compares the extracted list with the turn's facts. Anything
// the engine did not produce, including a name the world does not know, is a
// violation.

import type { WorldContent } from '../content/index.ts'
import type { Fact, GameState, TurnResult } from '../sim/types.ts'
import type { ExtractedFacts } from './extract.ts'
import { normalize } from './matcher.ts'

/** Prose is asked to be 60 to 130 words; past this it is not the passage asked for. */
export const PROSE_MAX_WORDS = 200

export interface CheckContext {
  content: WorldContent
  /** The state before and after the turn. */
  before: GameState
  after: GameState
  turn: TurnResult
  /** What the narrator was told in words: the facts, the summary and the recent prose. */
  told: string[]
}

export type ViolationKind =
  | 'empty' | 'tooLong' | 'absentName' | 'wrongDeath' | 'item' | 'actor' | 'place' | 'kill'

export interface Violation {
  kind: ViolationKind
  /** Said to the narrator when it is asked to write the passage again. */
  detail: string
}

type Kind = 'place' | 'person' | 'enemy' | 'item' | 'door'

interface Entry {
  id: string
  kind: Kind
  name: string
  aliases: string[]
}

function entries({ world }: WorldContent): Entry[] {
  const of = (kind: Kind, table: Record<string, { id: string; name: string; aliases: string[] }>): Entry[] =>
    Object.values(table).map(({ id, name, aliases }) => ({ id, kind, name, aliases }))
  return [
    ...of('place', world.locations),
    ...of('person', world.npcs),
    ...of('enemy', world.enemies),
    ...of('item', world.items),
    ...of('door', world.doors),
  ]
}

/** The ids the turn's facts of these kinds are about. */
function about(turn: TurnResult, field: 'item' | 'npc' | 'enemy', ...kinds: Fact['kind'][]): string[] {
  return turn.facts
    .filter((fact) => kinds.includes(fact.kind))
    .map((fact) => (fact as unknown as Record<string, string>)[field])
}

const dies = (turn: TurnResult): boolean => turn.facts.some((fact) => fact.kind === 'died')

// --- Keyword pass -----------------------------------------------------------

const escape = (text: string): string => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

function pattern(name: string): RegExp {
  const bare = name.replace(/^the /i, '')
  const proper = /(?:^| )\p{Lu}/u.test(bare)
  return new RegExp(`(?<![\\p{L}\\p{N}])${escape(bare)}${proper ? '' : '(?:s|es)?'}(?![\\p{L}\\p{N}])`, proper ? 'u' : 'iu')
}

/** The words that stand for this thing when looking for it in prose. */
function patterns(entry: Entry): RegExp[] {
  const words = [entry.name]
  if (entry.kind === 'person') words.push(...entry.name.split(' '))
  if (entry.kind === 'enemy') words.push(...entry.aliases)
  return words.map(pattern)
}

/** Everything the passage may name: what was or is in the scene, held, or part of the result. */
function allowedIds({ content, before, after, turn }: CheckContext): Set<string> {
  const { world } = content
  const ids = new Set<string>(content.remembered)
  for (const state of [before, after]) {
    const { scene, player } = state
    for (const id of [scene.locationId, ...scene.exits, ...scene.npcs, ...scene.items, ...player.items]) ids.add(id)
    for (const { id } of scene.enemies) ids.add(id)
  }
  for (const id of [turn.intent.target, turn.intent.item]) if (id !== null) ids.add(id)
  for (const fact of turn.facts) {
    for (const value of Object.values(fact)) if (typeof value === 'string') ids.add(value)
  }
  // A door goes with the places behind it.
  for (const id of [...ids]) {
    const door = Object.hasOwn(world.locations, id) ? world.locations[id].doorId : null
    if (door !== null) ids.add(door)
  }
  return ids
}

/** "you die", but not "before you die" or "if you drown". */
const DIES = /(?<!\b(?:if|before|or|unless|until|lest) )\byou (?:die\b|drown\b(?! out)|perish\b|are dead\b|are killed\b|are drowned\b|stop breathing\b|suffocate\b|burn to death\b|choke to death\b|freeze to death\b|asphyxiate\b)|\b(?:kills|killed) you\b|\byour death\b/i
const SURVIVES = /\byou (?:survive\b|should have died\b|cheat death\b|do not die\b|don['’]t die\b|refuse to die\b)/i

export function checkKeywords(prose: string, context: CheckContext): Violation[] {
  const violations: Violation[] = []
  const words = prose.split(/\s+/).filter(Boolean).length
  if (words === 0) return [{ kind: 'empty', detail: 'the passage was empty' }]
  if (words > PROSE_MAX_WORDS) violations.push({ kind: 'tooLong', detail: 'the passage was too long' })

  const text = prose.replaceAll('’', "'")
  const told = context.told.join('\n').replaceAll('’', "'")
  const allowed = allowedIds(context)
  for (const entry of entries(context.content)) {
    if (allowed.has(entry.id)) continue
    const found = patterns(entry)
    if (found.some((name) => name.test(told)) || !found.some((name) => name.test(text))) continue
    violations.push({ kind: 'absentName', detail: `it names ${entry.name}, which is not part of this moment` })
  }

  const died = dies(context.turn)
  if (!died && DIES.test(text)) violations.push({ kind: 'wrongDeath', detail: 'it says you die, and you do not' })
  if (died && SURVIVES.test(text)) violations.push({ kind: 'wrongDeath', detail: 'it says you survive, and you die' })
  return violations
}

// --- Extraction pass --------------------------------------------------------

const ARTICLE = /^(?:(?:the|a|an|your|my|his|her|their|some) )+/

const plain = (name: string): string => normalize(name).replace(ARTICLE, '')

/** The ids a written name can mean, among the given kinds. */
function meant(written: string, all: Entry[], ...kinds: Kind[]): string[] {
  const name = plain(written)
  const forms = [name, name.replace(/s$/, ''), name.replace(/es$/, '')]
  return all
    .filter((entry) => kinds.includes(entry.kind))
    .filter((entry) => [entry.name, ...entry.aliases].some((known) => forms.includes(plain(known))))
    .map((entry) => entry.id)
}

export function compareFacts(extracted: ExtractedFacts, context: CheckContext): Violation[] {
  const { content, before, after, turn } = context
  const all = entries(content)
  const violations: Violation[] = []
  const add = (kind: ViolationKind, detail: string): void => {
    violations.push({ kind, detail })
  }
  /** Every written name must mean one of these ids. */
  const within = (written: string[], ids: Set<string>, kind: ViolationKind, say: string, ...kinds: Kind[]): void => {
    for (const name of written) {
      if (plain(name) === '' || plain(name) === 'you') continue
      if (!meant(name, all, ...kinds).some((id) => ids.has(id))) add(kind, `${say}: ${name}`)
    }
  }

  const gained = new Set(about(turn, 'item', 'itemGained'))
  const lost = new Set(about(turn, 'item', 'itemLost', 'itemUsed'))
  within(extracted.gained, gained, 'item', 'you do not gain this', 'item')
  within(extracted.lost, lost, 'item', 'you do not lose this', 'item')

  const present = new Set<string>()
  for (const { scene } of [before, after]) {
    for (const id of scene.npcs) present.add(id)
    for (const { id } of scene.enemies) present.add(id)
  }
  for (const id of about(turn, 'npc', 'attitude')) present.add(id)
  for (const id of about(turn, 'enemy', 'enemyHit', 'enemyDown', 'enemyFled')) present.add(id)
  within(extracted.actors, present, 'actor', 'this one is not here to act', 'person', 'enemy')

  const down = new Set(about(turn, 'enemy', 'enemyDown'))
  within(extracted.died, down, 'kill', 'this one does not die', 'person', 'enemy')

  if (extracted.endsAt !== null) {
    const here = after.scene.locationId
    const { doorId, zone } = content.world.locations[here]
    const city = zone === 'city' && content.cityNames.some((name) => plain(name) === plain(extracted.endsAt!))
    const ids = meant(extracted.endsAt, all, 'place', 'door')
    if (!city && !ids.includes(here) && !(doorId !== null && ids.includes(doorId))) {
      add('place', `you do not end up here: ${extracted.endsAt}`)
    }
  }

  const died = dies(turn)
  if (extracted.playerDies && !died) add('wrongDeath', 'it says you die, and you do not')
  if (!extracted.playerDies && died) add('wrongDeath', 'it leaves out that you die')
  return violations
}
