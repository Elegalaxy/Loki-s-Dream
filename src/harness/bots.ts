// The players the harness runs. Each looks at the state and returns the next
// command, using only what a player could: the scene, its choices and free text.
//
// careful     does the five dives, searches where it passes, takes only small risks, heals and rests.
// talker      the same, but talks to everyone at length, in every manner.
// reckless    pushes on to the next beat, takes gambits, never heals.
// random      picks any offered choice; now and then it follows the story.
// improviser  half the time sends any intent at all, valid or not; else plays carefully.
// sneaker     careful, but never fights: it always sneaks past enemies.

import { assess } from '../sim/assess.ts'
import { optionId } from '../sim/scene.ts'
import { planAction } from '../sim/plan.ts'
import { clueFlag, itemsAt, npcsAt, openExits } from '../sim/place.ts'
import { nextInt } from '../sim/rng.ts'
import {
  ACTION_KINDS,
  APPROACHES,
  GOALS,
  MANNERS,
  STATS,
  type GameState,
  type Intent,
  type RngStream,
  type WorldDef,
} from '../sim/types.ts'

export const BOT_NAMES = ['random', 'careful', 'reckless', 'talker', 'improviser', 'sneaker'] as const
export type BotName = (typeof BOT_NAMES)[number]

/** How often, in percent, the random bot follows the story instead of picking any choice. */
export const RANDOM_FOLLOW_PERCENT = 30
/** How often, in percent, the improviser sends a random intent. */
export const IMPROVISE_PERCENT = 50
/** Below this HP a careful player heals or rests. */
const HURT = 60
/** Below this HP a careful player backs out of a fight. */
const WOUNDED = 35
const TRIES = 3
/** The chance of dying in one turn that a careful player still accepts. */
export const ACCEPTED_RISK = 0.15

export interface Memory {
  /** Attempts by key, so no bot repeats a failing action for ever. */
  tries: Map<string, number>
  /** Decided at the start, so every side and ending gets played: one flag of each decision. */
  wants: string[]
  ending: string
}

export interface BotContext {
  state: GameState
  world: WorldDef
  rng: RngStream
  memory: Memory
}

const pick = <T>(rng: RngStream, list: readonly T[]): T => list[nextInt(rng, 0, list.length - 1)]

/** The flags of each decision, in the order the world writes them: options that exclude each other are one. */
function decisions(world: WorldDef): string[][] {
  const groups = new Map<string, string[]>()
  for (const { setsFlag, excludes } of world.options) {
    if (setsFlag === null) continue
    const key = [...new Set([setsFlag, ...(excludes ?? [])])].sort().join()
    groups.set(key, [...(groups.get(key) ?? []), setsFlag])
  }
  return [...groups.values()]
}

export function createMemory(world: WorldDef, rng: RngStream): Memory {
  return {
    tries: new Map(),
    // Only a real choice draws.
    wants: decisions(world).map((flags) => (flags.length > 1 ? pick(rng, flags) : flags[0])),
    ending: pick(rng, Object.keys(world.endings)),
  }
}

const make = (action: Intent['action'], patch: Partial<Intent> = {}): Intent => ({ action, target: null, item: null, ...patch })

/** The offered choice that does this, or else the same thing typed by the player. */
function send(ctx: BotContext, intent: Intent): unknown {
  const offered = ctx.state.scene.options.find(
    (o) =>
      o.intent.action === intent.action &&
      o.intent.target === intent.target &&
      o.intent.item === intent.item &&
      // A written choice may decide something, so it is only taken on purpose.
      o.id.startsWith('g:'),
  )
  return offered ? { type: 'choose', optionId: offered.id } : { type: 'intent', intent, confirmed: true }
}

function can(ctx: BotContext, intent: Intent): boolean {
  return planAction(ctx.state, ctx.world, intent).ok
}

/** The chance that doing this now kills; certain for what cannot be done at all. */
function dying(ctx: BotContext, intent: Intent): number {
  const plan = planAction(ctx.state, ctx.world, intent)
  return plan.ok ? assess(ctx.state, ctx.world, intent, plan.rule, plan.as ?? intent).dying : 1
}

/** A fight for a careful player: strike while the odds allow, else get out the safest way. */
function fight(ctx: BotContext, step: string | null): unknown {
  const { scene, player } = ctx.state
  const attack = make('attack', { target: scene.enemies[0].id })
  if (player.hp >= WOUNDED && dying(ctx, attack) < ACCEPTED_RISK) return send(ctx, attack)
  const slip = step === null ? null : make('sneak', { target: step })
  if (slip && dying(ctx, slip) < ACCEPTED_RISK) return send(ctx, slip)
  const ways = scene.exits.flatMap((to) => [make('sneak', { target: to }), make('flee', { target: to })])
  return send(ctx, safest(ctx, ways) ?? attack)
}

/** The one least likely to kill, the first listed on a tie. */
function safest(ctx: BotContext, intents: Intent[]): Intent | null {
  let best: { intent: Intent; risk: number } | null = null
  for (const intent of intents) {
    const risk = dying(ctx, intent)
    if (best === null || risk < best.risk) best = { intent, risk }
  }
  return best?.intent ?? null
}

function tried(ctx: BotContext, key: string, limit = TRIES): boolean {
  const count = ctx.memory.tries.get(key) ?? 0
  if (count >= limit) return true
  ctx.memory.tries.set(key, count + 1)
  return false
}

function levelUp(ctx: BotContext): unknown {
  const { player } = ctx.state
  if (player.points > 0) {
    const open = STATS.filter((stat) => player.stats[stat] < 5)
    if (open.length > 0) return { type: 'spendPoint', stat: pick(ctx.rng, open) }
  }
  if (player.skillPicks > 0) {
    const open = Object.keys(ctx.world.skills).filter((skill) => !player.skills.includes(skill))
    if (open.length > 0) return { type: 'learnSkill', skill: pick(ctx.rng, open) }
  }
  return null
}

/** The ending or the wanted decision, when it is on offer. */
function story(ctx: BotContext): unknown {
  const offered = ctx.state.scene.options.flatMap((o) => {
    const written = ctx.world.options.find((w) => optionId(w) === o.id)
    return written ? [{ option: o, written }] : []
  })
  const endings = offered.filter((entry) => entry.written.ending !== null)
  const found =
    endings.find((entry) => entry.written.ending === ctx.memory.ending) ??
    offered.find((entry) => entry.written.setsFlag !== null && ctx.memory.wants.includes(entry.written.setsFlag))
  return found ? { type: 'choose', optionId: found.option.id } : null
}

/** Every location reachable now, nearest first, with the first step toward it. */
function routes(state: GameState, world: WorldDef): Map<string, string> {
  const start = state.scene.locationId
  const first = new Map<string, string>()
  const queue = [start]
  for (const id of queue) {
    for (const to of openExits(state, world, id)) {
      if (to === start || first.has(to)) continue
      first.set(to, first.get(id) ?? to)
      queue.push(to)
    }
  }
  return first
}

/** Where the story wants the player next, or null when it wants them where they are. */
export function storyGoal(ctx: BotContext): string | null {
  const { state, world, memory } = ctx
  const owed = (flag: string): string | null => {
    const written = world.options.find((o) => o.setsFlag === flag)
    const taken = world.options.some((o) => o.setsFlag !== null && o.excludes?.includes(flag) && state.flags[o.setsFlag])
    const from = world.beats.findIndex((beat) => beat.id === written?.beat)
    return written && !taken && !state.flags[flag] && from < state.beat.index ? written.locationId : null
  }
  const next = world.beats[state.beat.index]
  const due = memory.wants.map(owed).find((place) => place !== null)
  return due ?? (next ? next.trigger.locationId : (world.options.find((o) => o.ending === memory.ending)?.locationId ?? null))
}

/** The next step toward a place, or null when already there or there is no way. */
function toward(ctx: BotContext, goal: string | null): string | null {
  return goal === null ? null : (routes(ctx.state, ctx.world).get(goal) ?? null)
}

/** The first step toward the nearest place in the city. */
function outward(ctx: BotContext): string | null {
  for (const [place, step] of routes(ctx.state, ctx.world)) {
    if (ctx.world.locations[place].zone === 'city') return step
  }
  return null
}

function healItem(ctx: BotContext): Intent | null {
  for (const item of ctx.state.player.items) {
    if ((ctx.world.items[item].use?.heal ?? 0) > 0) {
      const intent = make('use_item', { item })
      if (can(ctx, intent)) return intent
    }
  }
  return null
}

/** Moves a step, sneaking past anything in the way. */
function walk(ctx: BotContext, to: string): unknown {
  return send(ctx, make(ctx.state.scene.enemies.length > 0 ? 'sneak' : 'go', { target: to }))
}

/** When there is nothing better: the first legal way to pass the turn. */
function idle(ctx: BotContext): unknown {
  const { scene } = ctx.state
  if (scene.enemies.length === 0) return send(ctx, make('rest'))
  const exit = scene.exits.length > 0 ? pick(ctx.rng, scene.exits) : null
  return send(ctx, exit !== null && nextInt(ctx.rng, 0, 1) === 0 ? make('flee', { target: exit }) : make('defend'))
}

function careful(ctx: BotContext, talker: boolean, sneaker = false): unknown {
  const told = story(ctx)
  if (told) return told
  const { state, world } = ctx
  const { scene, player } = state
  const here = scene.locationId
  const heal = player.hp < HURT ? healItem(ctx) : null
  if (heal) return send(ctx, heal)

  const goal = storyGoal(ctx)
  const step = toward(ctx, goal)

  if (scene.enemies.length > 0) {
    if (!sneaker) return fight(ctx, step)
    const ways = (step === null ? scene.exits : [step]).map((to) => make('sneak', { target: to }))
    return send(ctx, safest(ctx, ways) ?? make('attack', { target: scene.enemies[0].id }))
  }

  if (state.dive && state.dive.tide <= 2) {
    const up = outward(ctx)
    if (up !== null) return walk(ctx, up)
  }
  if (player.hp < HURT) return send(ctx, make('rest'))

  for (const item of itemsAt(state, world, here)) {
    if (!tried(ctx, `take:${here}:${item}`)) return send(ctx, make('take', { target: item }))
  }
  const unread = world.locations[here].clues.some((clue) => !state.flags[clueFlag(clue)])
  if (unread && !tried(ctx, `investigate:${here}`)) return send(ctx, make('investigate', { target: here }))
  for (const npc of npcsAt(state, world, here)) {
    const clue = world.npcs[npc].clue
    const wants = talker || (clue !== null && !state.flags[clueFlag(clue)])
    if (wants && !tried(ctx, `talk:${npc}`, TRIES)) {
      return send(ctx, make('talk', { target: npc, manner: talker ? pick(ctx.rng, MANNERS) : 'persuade' }))
    }
  }
  return step === null ? idle(ctx) : walk(ctx, step)
}

function reckless(ctx: BotContext): unknown {
  const told = story(ctx)
  if (told) return told
  const { scene } = ctx.state
  const gambit = scene.options.find((o) => o.archetype === 'gambit')
  if (gambit) return { type: 'choose', optionId: gambit.id }
  if (scene.enemies.length > 0) return send(ctx, make('attack', { target: scene.enemies[0].id }))
  for (const item of scene.items) {
    if (!tried(ctx, `take:${scene.locationId}:${item}`, 1)) return send(ctx, make('take', { target: item }))
  }
  const step = toward(ctx, storyGoal(ctx))
  return step === null ? idle(ctx) : walk(ctx, step)
}

function random(ctx: BotContext): unknown {
  if (nextInt(ctx.rng, 1, 100) <= RANDOM_FOLLOW_PERCENT) {
    const told = story(ctx)
    if (told) return told
    const step = toward(ctx, storyGoal(ctx))
    if (step !== null) return walk(ctx, step)
  }
  return { type: 'choose', optionId: pick(ctx.rng, ctx.state.scene.options).id }
}

/** Any intent at all: real and made-up ids, abilities nobody has. */
export function randomIntent(world: WorldDef, state: GameState, rng: RngStream): Intent {
  const { scene } = state
  const near = [scene.locationId, ...scene.exits, ...scene.npcs, ...scene.enemies.map((e) => e.id), ...scene.items]
  const anywhere = [...Object.keys(world.locations), ...Object.keys(world.npcs), ...Object.keys(world.items), 'nothing']
  const maybe = <T>(list: readonly T[]): T | null => (list.length > 0 && nextInt(rng, 0, 2) > 0 ? pick(rng, list) : null)
  const intent = make(pick(rng, ACTION_KINDS), {
    target: maybe(nextInt(rng, 0, 3) > 0 ? near : anywhere),
    item: maybe(nextInt(rng, 0, 3) > 0 ? state.player.items : Object.keys(world.items)),
  })
  if (intent.action === 'talk') intent.manner = pick(rng, MANNERS)
  if (intent.action === 'improvise') {
    intent.approach = pick(rng, APPROACHES)
    if (nextInt(rng, 0, 3) > 0) intent.goal = pick(rng, GOALS)
    if (nextInt(rng, 0, 9) === 0) intent.needs = ['flight']
  } else if (intent.action !== 'use_item') {
    intent.item = null
  }
  return intent
}

function improviser(ctx: BotContext): unknown {
  if (nextInt(ctx.rng, 1, 100) > IMPROVISE_PERCENT) return careful(ctx, false)
  return { type: 'intent', intent: randomIntent(ctx.world, ctx.state, ctx.rng), confirmed: true }
}

const BOTS: Record<BotName, (ctx: BotContext) => unknown> = {
  random,
  careful: (ctx) => careful(ctx, false),
  talker: (ctx) => careful(ctx, true),
  sneaker: (ctx) => careful(ctx, false, true),
  reckless,
  improviser,
}

export function decide(bot: BotName, ctx: BotContext): unknown {
  return levelUp(ctx) ?? BOTS[bot](ctx)
}
