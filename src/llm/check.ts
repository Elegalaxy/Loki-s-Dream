// Whether prose says only what the engine did (design section 4.2). Code decides
// in both passes.
//
// The keyword pass rejects a known name that the scene, the result and the
// recent history do not hold, and a death or survival that goes against the
// result. It matches names, a person's first or last name and creature aliases.
// Ordinary words are left to the second pass: place and item aliases such as
// "well" or "key", and a creature alias such as "shroud". A capitalised name
// must be capitalised in the prose ("steps" are not the Steps), a one-word
// place needs its "the", and a one-word item such as "rope" counts only as
// "your rope". A likeness ("like a rat") and a compound ("rat-grey") name
// nothing.
//
// The second pass compares the extracted list with the turn's facts. Anything
// the engine did not produce, including a name the world does not know, is a
// violation. A described name ("the wounded crab") means what it ends in, and
// whoever the turn's own account names may act.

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
  /** The plain account of this turn's facts, also part of `told`. */
  account?: string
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

/** Creature aliases that good prose uses as plain words. */
const PLAIN_ALIASES = new Set(['the undertow', 'lampless', 'shroud', 'husk'])

/** A name that is also an order: "Tuck your chin in." */
const NOT_A_NAME: Record<string, string> = { Tuck: ' (?:your|the|it|them|a|in)(?![\\p{L}])' }

/** Matches the words standing alone, not inside a longer or hyphenated word. */
function pattern(words: string, { before = '', after = '', plural = false } = {}): RegExp {
  const proper = /(?:^| )\p{Lu}/u.test(words)
  const tail = plural && !proper ? '(?:s|es)?' : ''
  return new RegExp(`(?<![\\p{L}\\p{N}-])${before}${escape(words)}${tail}(?![\\p{L}\\p{N}-])${after}`, proper ? 'u' : 'iu')
}

/** The words that stand for this thing when looking for it in prose. */
function patterns({ kind, name, aliases }: Entry): RegExp[] {
  const bare = name.replace(/^the /i, '')
  const single = !bare.includes(' ')
  if (kind === 'person') {
    return [...new Set([bare, ...bare.split(' ')])].map((word) =>
      pattern(word, { after: Object.hasOwn(NOT_A_NAME, word) ? `(?!${NOT_A_NAME[word]})` : '' }),
    )
  }
  if (kind === 'place' || kind === 'door') {
    return [pattern(bare, { before: single && bare !== name ? '[Tt]he ' : '', plural: true })]
  }
  const unlike = '(?<!\\b[Ll]ike (?:a|an) )'
  if (kind === 'item') {
    const ordinary = single && bare === bare.toLowerCase()
    return [pattern(bare, ordinary ? { before: '[Yy]our ' } : { before: unlike, plural: true })]
  }
  return [name, ...aliases]
    .filter((alias) => !PLAIN_ALIASES.has(alias))
    .map((alias) => pattern(alias.replace(/^the /i, ''), { before: unlike, plural: true }))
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

/** "you die", but not "you drown in the noise", "you are dead tired" or a death that only nearly came. */
const DIES = new RegExp(
  [
    '(?<!\\b(?:if|before|or|unless|until|lest) )\\byou(?:' +
      [
        ' die\\b',
        ' drown\\b(?! out\\b| in (?:\\w+ )?(?:noise|sound|thought|detail|paper|memor))',
        ' perish\\b',
        "(?: are|'re) (?:dead\\b(?! (?:tired|certain|sure|still|quiet|cent|ahead|set|on))|killed\\b|slain\\b|drowned\\b)",
        ' stop breathing\\b',
        ' breathe your last\\b',
        ' suffocate\\b',
        ' (?:bleed|burn|choke|freeze) to death\\b',
        ' asphyxiate\\b',
      ].join('|') +
      ')',
    '(?<!\\b(?:have|nearly|almost) )\\b(?:kills|killed) you\\b(?! to\\b)',
    '(?<!\\b(?:of|since|after|before|about) )\\byour death\\b',
  ].join('|'),
  'gi',
)
const SURVIVES = /\byou (?:survive\b|should have died\b|cheat death\b|do not die\b|don['’]t die\b|refuse to die\b)/i

/** A death said outright, not under an "if" earlier in the same sentence. */
function saysDeath(text: string): boolean {
  return [...text.matchAll(DIES)].some((match) => {
    const sentence = text.slice(0, match.index).split(/[.!?;:]/).at(-1)!
    return !/(?<!\bas )\bif\b|\bunless\b|\blest\b/i.test(sentence)
  })
}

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
  if (!died && saysDeath(text)) violations.push({ kind: 'wrongDeath', detail: 'it says you die, and you do not' })
  if (died && SURVIVES.test(text)) violations.push({ kind: 'wrongDeath', detail: 'it says you survive, and you die' })
  return violations
}

// --- Extraction pass --------------------------------------------------------

const ARTICLE = /^(?:(?:the|a|an|your|my|his|her|their|some) )+/

const plain = (name: string): string => normalize(name).replace(ARTICLE, '')

/** Words before a name that make it someone or something else. */
const ANOTHER = new Set(['another', 'second', 'third', 'other', 'new', 'more', 'two', 'three', 'many', 'of', 'and'])

/**
 * Whether the written name is this known one, alone or described ("the rusty
 * pry bar", "Registrar Marsh"). At most two words may describe it, each in small
 * letters, a possessive or another of its names.
 */
function means(written: string, known: string, names: string[]): boolean {
  const name = plain(written)
  if ([name, name.replace(/s$/, ''), name.replace(/es$/, '')].includes(known)) return true
  if (!name.endsWith(` ${known}`)) return false
  const words = written.trim().split(/\s+/)
  while (words.length > 0 && ARTICLE.test(`${words[0].toLowerCase()} `)) words.shift()
  const extra = words.slice(0, words.length - known.split(' ').length)
  const own = names.map(plain)
  return (
    extra.length <= 2 &&
    extra.every((word) => !ANOTHER.has(plain(word)) && (word === word.toLowerCase() || /['’]s$/.test(word) || own.includes(plain(word))))
  )
}

/** The ids a written name can mean, among the given kinds. */
function meant(written: string, all: Entry[], ...kinds: Kind[]): string[] {
  return all
    .filter((entry) => kinds.includes(entry.kind))
    .filter(({ name, aliases }) => [name, ...aliases].some((known) => means(written, plain(known), [name, ...aliases])))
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
  // A beat or an ending may have someone act who is not in the room.
  const account = (context.account ?? '').replaceAll('’', "'")
  for (const entry of all) {
    if ((entry.kind === 'person' || entry.kind === 'enemy') && patterns(entry).some((name) => name.test(account))) present.add(entry.id)
  }
  within(extracted.actors, present, 'actor', 'this one is not here to act', 'person', 'enemy')

  const down = new Set(about(turn, 'enemy', 'enemyDown'))
  within(extracted.died, down, 'kill', 'this one does not die', 'person', 'enemy')

  if (extracted.endsAt !== null) {
    const here = after.scene.locationId
    const { doorId, zone } = content.world.locations[here]
    const city = zone === 'city' && content.cityNames.some((name) => plain(name) === plain(extracted.endsAt!))
    const ids = meant(extracted.endsAt, all, 'place', 'door')
    // An ending may leave you somewhere its own words name.
    const told = turn.facts.some((fact) => fact.kind === 'ending') &&
      all.some((entry) => ids.includes(entry.id) && patterns(entry).some((name) => name.test(account)))
    if (!city && !told && !ids.includes(here) && !(doorId !== null && ids.includes(doorId))) {
      add('place', `you do not end up here: ${extracted.endsAt}`)
    }
  }

  const died = dies(turn)
  if (extracted.playerDies && !died) add('wrongDeath', 'it says you die, and you do not')
  if (!extracted.playerDies && died) add('wrongDeath', 'it leaves out that you die')
  return violations
}
