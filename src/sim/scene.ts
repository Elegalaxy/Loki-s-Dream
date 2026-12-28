// The scene and its choices (design section 6). Every legal option is gathered
// from general rules and from the choices written for the place and beat. Then
// 3 to 5 with different archetypes are picked: quiet scenes keep an aggressive
// and a cautious anchor, and story choices come first: endings, then open
// decisions, then the current beat's own.

import { assess } from './assess.ts'
import { CHOICES_MAX_QUIET, CHOICES_MAX_TENSE, NO_CHANCE_ACTIONS } from './constants.ts'
import { nameOf, pickLabel } from './labels.ts'
import { enemiesAt, itemsAt, npcsAt, openExits } from './place.ts'
import { planAction } from './plan.ts'
import { nextInt } from './rng.ts'
import type { Archetype, AuthoredOption, GameState, Intent, LabelKey, Option, Scene, WorldDef } from './types.ts'

const ANCHORS: readonly Archetype[] = ['aggressive', 'cautious']

export const optionId = (authored: AuthoredOption): string => `a:${authored.id}`

export const currentBeat = (state: GameState, world: WorldDef): string | null =>
  world.beats[state.beat.index - 1]?.id ?? null

/**
 * Whether a written choice is open now. A decision stays open from its beat
 * onward until it, or an alternative to it, is taken: the story must not move
 * past it unasked. Any other choice tied to a beat lasts only while that beat
 * is the current one.
 */
function inPlay(state: GameState, world: WorldDef, option: AuthoredOption): boolean {
  const decided = [option.setsFlag, ...(option.excludes ?? [])]
  if (decided.some((flag) => flag !== null && state.flags[flag])) return false
  if (option.beat === null) return true
  if (option.setsFlag === null || option.ending !== null) return option.beat === currentBeat(state, world)
  const from = world.beats.findIndex((beat) => beat.id === option.beat)
  return from >= 0 && from < state.beat.index
}

const isStory = (option: AuthoredOption): boolean =>
  option.beat !== null || option.setsFlag !== null || option.ending !== null

/** Endings, then open decisions, then the rest of the beat's choices. */
const storyRank = (option: AuthoredOption): number => (option.ending !== null ? 0 : option.setsFlag !== null ? 1 : 2)

interface Candidate {
  id: string
  archetype: Archetype
  intent: Intent
  /** Set for an authored choice; general ones take a template. */
  authored: AuthoredOption | null
  key: LabelKey | null
}

function general(state: GameState, scene: Scene): Candidate[] {
  const found: Candidate[] = []
  const add = (key: LabelKey, archetype: Archetype, intent: Partial<Intent> & Pick<Intent, 'action'>): void => {
    const full: Intent = { target: null, item: null, ...intent }
    found.push({ id: `g:${key}:${full.target ?? full.item ?? ''}`, archetype, intent: full, authored: null, key })
  }
  const fighting = scene.enemies.length > 0

  for (const { id } of scene.enemies) add('attack', 'aggressive', { action: 'attack', target: id })
  if (fighting) add('defend', 'cautious', { action: 'defend' })
  else add('rest', 'cautious', { action: 'rest' })

  for (const exit of scene.exits) {
    add('sneak', 'stealthy', { action: 'sneak', target: exit })
    if (fighting) add('flee', 'cautious', { action: 'flee', target: exit })
    else {
      add('head', 'exploratory', { action: 'go', target: exit })
      add('push', 'aggressive', { action: 'go', target: exit })
    }
  }

  if (fighting) {
    for (const { id } of scene.enemies) add('study', 'strategic', { action: 'investigate', target: id })
  } else {
    add('investigate', 'exploratory', { action: 'investigate', target: scene.locationId })
  }

  for (const npc of scene.npcs) {
    add('persuade', 'diplomatic', { action: 'talk', target: npc, manner: 'persuade' })
    add('ask', 'diplomatic', { action: 'talk', target: npc, manner: 'ask' })
    add('intimidate', 'aggressive', { action: 'talk', target: npc, manner: 'intimidate' })
    add('deceive', 'creative', { action: 'talk', target: npc, manner: 'deceive' })
  }
  for (const item of new Set(scene.items)) add('take', 'greedy', { action: 'take', target: item })
  for (const item of new Set(state.player.items)) add('use', 'strategic', { action: 'use_item', item })
  return found
}

/** The numbers shown with a choice, or null when the engine would not take it now. */
function shownOdds(
  state: GameState,
  world: WorldDef,
  intent: Intent,
  authored: AuthoredOption | null,
): Pick<Option, 'chance' | 'danger'> | null {
  const plan = planAction(state, world, intent)
  if (!plan.ok) return null
  const odds = assess(state, world, intent, plan.rule, plan.as ?? intent, authored?.damage ?? null)
  return { chance: NO_CHANCE_ACTIONS.includes(intent.action) ? null : odds.chance, danger: odds.label }
}

/** The option as the player sees it, or null when the engine would not take it now. */
function toOption(state: GameState, world: WorldDef, candidate: Candidate): Option | null {
  const { intent, authored } = candidate
  const shown = shownOdds(state, world, intent, authored)
  if (shown === null) return null
  const label = authored
    ? authored.label
    : pickLabel(state.rng.scene, world.labels[candidate.key!], {
        target: intent.target === null ? undefined : nameOf(world, intent.target),
        item: intent.item === null ? undefined : nameOf(world, intent.item),
      })
  if (label === null) return null
  return { id: candidate.id, archetype: candidate.archetype, intent: { ...intent }, label, ...shown }
}

/**
 * A saved screen under today's rules: its choices keep their words and get
 * today's numbers, and a choice or way out that is no longer possible is
 * dropped. No stream of the state is drawn from and no turn passes. A screen
 * that would be left with no choice is built afresh, from a copy of the state.
 * A state made by these rules comes back with the same content.
 */
export function refreshScene(state: GameState, world: WorldDef): GameState {
  if (state.phase !== 'play') return state
  const { scene } = state
  const open = openExits(state, world, scene.locationId)
  const options = scene.options.flatMap((option) => {
    let authored: AuthoredOption | null = null
    if (option.id.startsWith('a:')) {
      authored = world.options.find((written) => optionId(written) === option.id) ?? null
      if (authored === null) return []
    }
    const shown = shownOdds(state, world, option.intent, authored)
    return shown === null ? [] : [{ ...option, ...shown }]
  })
  const exits = scene.exits.filter((exit) => open.includes(exit))
  if (options.length === 0) return { ...state, scene: buildScene(structuredClone(state), world, scene.locationId) }
  return { ...state, scene: { ...scene, exits, options } }
}

/**
 * Builds the scene at a location and makes it the state's scene. Draws from the
 * scene stream, so call it on a state being built, never on a finished one.
 */
export function buildScene(state: GameState, world: WorldDef, locationId: string): Scene {
  const enemies = enemiesAt(state, world, locationId)
  const scene: Scene = {
    locationId,
    mood: enemies.length > 0 ? 'active' : 'quiet',
    npcs: npcsAt(state, world, locationId),
    enemies,
    items: itemsAt(state, world, locationId),
    exits: openExits(state, world, locationId),
    options: [],
  }
  // The checks read the location from the state.
  state.scene = scene
  if (state.phase !== 'play') return scene

  const here = world.options.filter((option) => option.locationId === locationId && inPlay(state, world, option))
  const authored = (option: AuthoredOption): Candidate =>
    ({ id: optionId(option), archetype: option.archetype, intent: option.intent, authored: option, key: null })
  const legal = (candidate: Candidate): boolean => planAction(state, world, candidate.intent).ok
  // Story choices are offered first and in this order, so none is left to chance.
  const story = here.filter(isStory).sort((a, b) => storyRank(a) - storyRank(b)).map(authored).filter(legal)
  const rest = [...here.filter((option) => !isStory(option)).map(authored), ...general(state, scene)].filter(legal)
  if (story.length > 0) scene.mood = 'forced'

  const max = scene.mood === 'quiet' ? CHOICES_MAX_QUIET : CHOICES_MAX_TENSE
  const picked = new Map<Archetype, Option>()
  const offer = (pool: Candidate[]): void => {
    // Try the pool in a random order until one can be labelled.
    const left = [...pool]
    while (left.length > 0 && picked.size < max) {
      const [candidate] = left.splice(nextInt(state.rng.scene, 0, left.length - 1), 1)
      if (picked.has(candidate.archetype)) continue
      const option = toOption(state, world, candidate)
      if (option) picked.set(option.archetype, option)
    }
  }

  for (const candidate of story) {
    if (picked.has(candidate.archetype) || picked.size >= max) continue
    const option = toOption(state, world, candidate)
    if (option) picked.set(option.archetype, option)
  }
  if (scene.mood === 'quiet') {
    for (const anchor of ANCHORS) offer(rest.filter((candidate) => candidate.archetype === anchor))
  }
  // Archetypes first, then one choice within each, so many exits do not crowd out the rest.
  const archetypes = [...new Set(rest.map((candidate) => candidate.archetype))]
  while (archetypes.length > 0 && picked.size < max) {
    const [archetype] = archetypes.splice(nextInt(state.rng.scene, 0, archetypes.length - 1), 1)
    offer(rest.filter((candidate) => candidate.archetype === archetype))
  }
  scene.options = [...picked.values()]
  return scene
}
