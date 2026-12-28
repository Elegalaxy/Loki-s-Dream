// Template narration: a turn's facts in one to three plain sentences, used with
// no key and whenever model prose is rejected. It says only what the facts say.
// The first sentence is the action and how it went, the second what changed, the
// third what it means for the story. An ending has its own three sentences.

import type { StoryText } from '../content/types.ts'
import type { Fact, Intent, Tier, TurnResult, WorldDef } from '../sim/types.ts'

export interface TemplateContext {
  world: WorldDef
  story: StoryText
  /** The flags after the turn; endings are told differently by them. */
  flags: Record<string, number>
}

/**
 * A name as it reads in a sentence: enemies and items take "the", people and
 * places are as written, and so is an item named after a person ("Ilven's
 * hook"). An id the world does not know is never shown raw.
 */
function called(world: WorldDef, id: string | null, otherwise = 'it'): string {
  if (id === null) return otherwise
  if (Object.hasOwn(world.enemies, id)) return `the ${world.enemies[id].name}`
  if (Object.hasOwn(world.items, id)) {
    const { name } = world.items[id]
    const owned = Object.values(world.npcs).some((npc) => name.startsWith(`${npc.name.split(' ')[0]}'s `))
    return owned ? name : `the ${name}`
  }
  if (Object.hasOwn(world.npcs, id)) return world.npcs[id].name
  return Object.hasOwn(world.locations, id) ? world.locations[id].name : otherwise
}

function attempt(world: WorldDef, intent: Intent): string {
  const at = (otherwise: string): string => called(world, intent.target, otherwise)
  switch (intent.action) {
    case 'attack': return `You attack ${at('your enemy')}`
    case 'defend': return 'You set your guard'
    case 'flee': return `You run for ${at('the way out')}`
    case 'sneak': return `You slip toward ${at('the way out')}`
    case 'talk': {
      const verb = { persuade: 'try to win over', intimidate: 'lean on', deceive: 'spin a story to', ask: 'question' }
      return `You ${verb[intent.manner ?? 'ask']} ${at('them')}`
    }
    case 'investigate': return intent.target === null ? 'You look around you' : `You search ${at('around you')}`
    case 'use_item': return `You use ${called(world, intent.item, 'what you carry')}`
    case 'take': return `You reach for ${at('it')}`
    case 'go': return `You head for ${at('the way on')}`
    case 'rest': return 'You stop to rest'
    case 'improvise': return 'You try it your own way'
  }
}

const OUTCOMES: Record<Tier, string> = {
  critSuccess: 'it goes better than you hoped',
  success: 'it works',
  partial: 'it works, though not cleanly',
  failure: 'it does not come off',
  critFailure: 'it goes badly wrong',
}

/** Going and resting happen whatever the roll, so only the manner differs. */
const CERTAIN: Record<Tier, string> = {
  critSuccess: 'all goes smoothly',
  success: 'nothing troubles you',
  partial: 'not as quietly as you would like',
  failure: 'not quietly at all',
  critFailure: 'it costs you',
}

function lead(world: WorldDef, turn: TurnResult): string | null {
  if (turn.tier === null) return null
  const certain = turn.intent.action === 'go' || turn.intent.action === 'rest'
  return `${attempt(world, turn.intent)}, and ${(certain ? CERTAIN : OUTCOMES)[turn.tier]}`
}

const plural = (count: number, word: string): string => `${count} ${word}${count === 1 ? '' : 's'}`

const STATUSES: Record<string, { on: string; off: string }> = {
  scarred: { on: 'the return leaves you scarred', off: 'the scarring fades' },
  braced: { on: 'you stand braced', off: 'you let your guard drop' },
}

/** What changed, as a clause starting in lower case. */
function change(context: TemplateContext, fact: Fact): string {
  const { world } = context
  const { words } = context.story
  switch (fact.kind) {
    case 'damage':
      return fact.who === 'player'
        ? `you take ${fact.amount} damage`
        : `${called(world, fact.who, 'your enemy')} takes ${fact.amount} damage`
    case 'heal': return `you recover ${fact.amount} HP`
    case 'itemGained': return `you gain ${called(world, fact.item)}`
    case 'itemLost': return `you lose ${called(world, fact.item)}`
    case 'itemUsed': return `you put ${called(world, fact.item)} to work`
    case 'moved': return `you reach ${called(world, fact.to, 'another place')}`
    case 'attitude': return `${called(world, fact.npc, 'they')} ${fact.delta > 0 ? 'warms to you' : 'cools toward you'}`
    case 'enemyHit': return `${called(world, fact.enemy, 'your enemy')} takes ${plural(fact.hits, 'hit')}`
    case 'enemyDown': return `${called(world, fact.enemy, 'your enemy')} goes down`
    case 'enemyFled': return `${called(world, fact.enemy, 'your enemy')} flees`
    case 'status': {
      const status = STATUSES[fact.id] ?? { on: 'something has changed in you', off: 'you feel yourself again' }
      return fact.turns > 0 ? status.on : status.off
    }
    case 'learned': return `you learn that ${world.clues[fact.clue]?.text ?? 'there is more here than it seems'}`
    case 'tide':
      return (fact.amount < 0 ? words.clockLost : words.clockWon).replace('{turns}', plural(Math.abs(fact.amount), 'turn'))
    case 'complication':
      return { tide: 'the delay costs you', alarm: 'something here is now alert to you', attitude: 'it is taken badly' }[fact.what]
    case 'xp': return `you gain ${fact.amount} experience`
    case 'levelUp': return `you reach level ${fact.level}`
    case 'beat': return context.story.beats[fact.beat] ?? 'the story moves on'
    case 'decided': return context.story.decisions[fact.flag] ?? 'your choice is made'
    case 'died': return 'you die'
    case 'returned': return words.pulledBack.replace('{place}', called(world, fact.at, words.home))
    case 'cheatedDeath': return 'you should have died, and did not'
    case 'impossible': return `that cannot be done, because ${fact.reason}`
    case 'ending': return ending(context, fact.id)
  }
}

/** Whole sentences: the opening, then what each decision came to. */
function ending({ story, flags }: TemplateContext, id: string): string {
  const text = story.endings[id]
  if (!text) return 'Your story ends here.'
  const parts = text.parts.map((part) => part.cases.find(({ flag }) => (flags[flag] ?? 0) > 0)?.text ?? part.otherwise)
  return [text.opening, ...parts].join(' ')
}

/** These say what the turn meant, and get the last sentence to themselves. */
const TURNING: readonly Fact['kind'][] = ['beat', 'decided', 'died', 'returned', 'cheatedDeath']

function sentence(clauses: (string | null)[], between: string): string | null {
  const text = clauses.filter((clause) => clause !== null).join(between)
  return text === '' ? null : `${text[0].toUpperCase()}${text.slice(1)}.`
}

export function renderTurn(context: TemplateContext, turn: TurnResult): string {
  const closing = turn.facts.find((fact) => fact.kind === 'ending')
  if (closing) return change(context, closing)
  // Said once: the lead already names where you went, and experience is one sum.
  const xp = turn.facts.reduce((sum, fact) => sum + (fact.kind === 'xp' ? fact.amount : 0), 0)
  const told = turn.facts.filter(
    (fact) => fact.kind !== 'xp' && !(fact.kind === 'moved' && turn.intent.action === 'go' && fact.to === turn.intent.target),
  )
  if (xp > 0) told.push({ kind: 'xp', amount: xp })
  const clauses = (turning: boolean): string[] =>
    told.filter((fact) => TURNING.includes(fact.kind) === turning).map((fact) => change(context, fact))
  const sentences = [
    sentence([lead(context.world, turn)], ''),
    sentence(clauses(false), '; '),
    sentence(clauses(true), '; '),
  ]
  return sentences.filter((text) => text !== null).join(' ')
}
