// Free text with no model: simple commands ("attack the crab", "go to the
// hall") become intents by keywords, names and aliases. The text must start with
// a known verb. A name the world knows is passed on even when it is not here, so
// the engine says why, at no cost. Everything else is an improvisation with no
// goal, which can gain nothing.

import type { ActionKind, Approach, GameState, Intent, Manner, WorldDef } from '../sim/types.ts'

interface Verb {
  words: string[]
  action: ActionKind
  manner?: Manner
}

const VERBS: Verb[] = [
  { action: 'attack', words: ['attack', 'hit', 'strike', 'stab', 'kill', 'fight'] },
  { action: 'defend', words: ['defend', 'guard', 'block', 'brace'] },
  { action: 'flee', words: ['flee', 'run', 'escape', 'retreat'] },
  { action: 'sneak', words: ['sneak', 'creep', 'slip'] },
  { action: 'talk', manner: 'ask', words: ['talk', 'speak', 'ask', 'question'] },
  { action: 'talk', manner: 'persuade', words: ['persuade', 'convince'] },
  { action: 'talk', manner: 'intimidate', words: ['intimidate', 'threaten'] },
  { action: 'talk', manner: 'deceive', words: ['deceive', 'trick', 'lie to'] },
  { action: 'investigate', words: ['investigate', 'search', 'examine', 'inspect', 'study', 'look'] },
  { action: 'use_item', words: ['use', 'drink', 'apply'] },
  { action: 'take', words: ['take', 'grab', 'pick up', 'collect', 'get'] },
  { action: 'go', words: ['go', 'walk', 'head', 'travel', 'return', 'enter', 'swim', 'climb'] },
  { action: 'rest', words: ['rest', 'sleep', 'wait'] },
]

/** Words that add nothing to a simple command. */
const FILLERS = new Set(
  ['the', 'a', 'an', 'to', 'at', 'it', 'them', 'with', 'around', 'here', 'up', 'down', 'my', 'some', 'on', 'for',
    'into', 'in', 'toward', 'towards', 'back', 'away', 'from', 'room', 'area', 'place', 'awhile', 'while'],
)

const PREAMBLE = /^(?:i |we )?(?:(?:want|try|decide|am going) to |will )?/

const APPROACH_WORDS: [Approach, RegExp][] = [
  ['force', /\b(?:smash|break|push|pull|kick|force|shove|lift)\b/],
  ['finesse', /\b(?:climb|jump|leap|swim|dance|balance|dodge)\b/],
  ['social', /\b(?:sing|shout|plead|beg|bargain|call|pray)\b/],
]

export function normalize(text: string): string {
  return text.toLowerCase().replace(/['’]/g, '').replace(/[^a-z0-9]+/g, ' ').trim()
}

interface Named {
  id: string
  names: string[]
}

const named = (entry: { id: string; name: string; aliases: string[] }): Named =>
  ({ id: entry.id, names: [entry.name, ...entry.aliases] })

/** The longest name found as whole words, and what is left of the text without it. */
function find(rest: string, candidates: Named[]): { id: string; left: string } | null {
  const padded = ` ${rest} `
  let best: { id: string; name: string } | null = null
  for (const { id, names } of candidates) {
    for (const raw of names) {
      const name = normalize(raw).replace(/^the /, '')
      if (name !== '' && padded.includes(` ${name} `) && name.length > (best?.name.length ?? 0)) best = { id, name }
    }
  }
  return best === null ? null : { id: best.id, left: padded.replace(` ${best.name} `, ' ').trim() }
}

const onlyFillers = (rest: string): boolean => rest.split(' ').every((word) => word === '' || FILLERS.has(word))

/** Something here first, otherwise anything of that kind in the world. */
const lookUp = (rest: string, here: Named[], anywhere: Named[]) => find(rest, here) ?? find(rest, anywhere)

/** The intent for a simple command, or null when the text is not one. */
function command(text: string, state: GameState, world: WorldDef): Intent | null {
  const words = text.replace(PREAMBLE, '')
  let found: { verb: Verb; rest: string } | null = null
  for (const verb of VERBS) {
    const word = verb.words.find((w) => words === w || words.startsWith(`${w} `))
    if (word) {
      found = { verb, rest: words.slice(word.length).trim() }
      break
    }
  }
  if (!found) return null

  const { verb: { action, manner }, rest } = found
  const { scene } = state
  const bare = onlyFillers(rest)
  const intent = (target: string | null, item: string | null = null): Intent =>
    manner ? { action, target, item, manner } : { action, target, item }
  const pick = (table: Record<string, { id: string; name: string; aliases: string[] }>, ids: string[]) =>
    lookUp(rest, ids.map((id) => named(table[id])), Object.values(table).map(named))

  switch (action) {
    case 'attack': {
      const enemies = scene.enemies.map((enemy) => enemy.id)
      const hit = pick(world.enemies, enemies)
      if (hit) return intent(hit.id)
      return bare ? intent(enemies[0] ?? null) : null
    }
    case 'talk': {
      const hit = pick(world.npcs, scene.npcs)
      if (hit) return intent(hit.id)
      return bare && scene.npcs.length === 1 ? intent(scene.npcs[0]) : null
    }
    case 'go':
    case 'sneak':
    case 'flee': {
      // An exit can also be called by the door it leads into. A shut one too, so
      // the engine can say why it is shut.
      const ways = new Set([...scene.exits, ...world.locations[scene.locationId].exits.map((exit) => exit.to)])
      const exits = [...ways].map((id) => {
        const exit = named(world.locations[id])
        const door = world.locations[id].doorId
        if (door !== null && door !== world.locations[scene.locationId].doorId) {
          exit.names.push(world.doors[door].name, ...world.doors[door].aliases)
        }
        return exit
      })
      const hit = lookUp(rest, exits, Object.values(world.locations).map(named))
      if (hit) return intent(hit.id)
      return bare && action !== 'go' ? intent(scene.exits[0] ?? null) : null
    }
    case 'take': {
      const hit = pick(world.items, scene.items)
      return hit && onlyFillers(hit.left) ? intent(hit.id) : null
    }
    case 'use_item': {
      const hit = pick(world.items, state.player.items)
      return hit && onlyFillers(hit.left) ? intent(null, hit.id) : null
    }
    case 'investigate': {
      if (bare) return intent(scene.locationId)
      const present = [
        named(world.locations[scene.locationId]),
        ...scene.npcs.map((id) => named(world.npcs[id])),
        ...scene.enemies.map(({ id }) => named(world.enemies[id])),
        ...scene.items.map((id) => named(world.items[id])),
      ]
      const hit = find(rest, present)
      return hit ? intent(hit.id) : null
    }
    case 'defend':
    case 'rest':
      return bare ? intent(null) : null
    default:
      return null
  }
}

export function matchIntent(input: string, state: GameState, world: WorldDef): Intent {
  const text = normalize(input)
  const simple = command(text, state, world)
  if (simple) return simple
  const approach = APPROACH_WORDS.find(([, words]) => words.test(text))?.[0] ?? 'cunning'
  return { action: 'improvise', target: null, item: null, approach }
}
