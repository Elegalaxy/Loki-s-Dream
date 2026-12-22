// The non-combat actions (design sections 8 and 9): when each is allowed, and
// what each outcome tier does. An effect mutates the draft it is given and
// reports every change as a fact, because the narrator may claim nothing else.
//
// go     always arrives; partial or worse alarms the destination. Enemies block it.
// sneak  gets past enemies; failure stays put and alarms this place.
// take   gets the item unless the roll fails.
// use    critical success keeps the item; partial gets half; failure does nothing.
// investigate, talk  reveal clues; talk also moves attitude.
// rest   always heals; partial or worse alarms this place.
// A critical failure also scrapes, except in talk, use and rest.

import {
  ATTITUDE_MAX,
  ATTITUDE_MIN,
  HP_MAX,
  INVESTIGATE_CLUES,
  REST_HEAL,
  SCRAPE_DAMAGE_MAX,
  SCRAPE_DAMAGE_MIN,
  TALK_ATTITUDE,
  USE_ITEM_PARTIAL_PERCENT,
} from './constants.ts'
import { alarmFlag, clueFlag, enemiesAt, itemsAt, openExits, takenFlag } from './game.ts'
import { nextInt } from './rng.ts'
import type { Fact, GameState, Intent, Tier, WorldDef } from './types.ts'

export interface ActionRule {
  /** Why the action cannot be done now, or null when it can. */
  problem(state: GameState, world: WorldDef, intent: Intent): string | null
  apply(draft: GameState, world: WorldDef, intent: Intent, tier: Tier): Fact[]
}

const costly = (tier: Tier): boolean => tier === 'partial' || tier === 'failure' || tier === 'critFailure'
const succeeded = (tier: Tier): boolean => tier === 'critSuccess' || tier === 'success' || tier === 'partial'

function alarm(draft: GameState, locationId: string): Fact[] {
  const flag = alarmFlag(locationId)
  if (draft.flags[flag]) return []
  draft.flags[flag] = 1
  return [{ kind: 'complication', what: 'alarm' }]
}

function scrape(draft: GameState): Fact[] {
  const rolled = nextInt(draft.rng.damage, SCRAPE_DAMAGE_MIN, SCRAPE_DAMAGE_MAX)
  const amount = Math.min(rolled, draft.player.hp - 1)
  if (amount <= 0) return []
  draft.player.hp -= amount
  return [{ kind: 'damage', who: 'player', amount }]
}

function heal(draft: GameState, wanted: number): Fact[] {
  const amount = Math.min(wanted, HP_MAX - draft.player.hp)
  if (amount <= 0) return []
  draft.player.hp += amount
  return [{ kind: 'heal', amount }]
}

function move(draft: GameState, to: string): Fact[] {
  draft.scene.locationId = to
  return [{ kind: 'moved', to }]
}

function unlearnedClues(state: GameState, world: WorldDef, locationId: string): string[] {
  return world.locations[locationId].clues.filter((clue) => !state.flags[clueFlag(clue)])
}

function learn(draft: GameState, clue: string): Fact[] {
  if (draft.flags[clueFlag(clue)]) return []
  draft.flags[clueFlag(clue)] = 1
  return [{ kind: 'learned', clue }]
}

function exitProblem(state: GameState, world: WorldDef, intent: Intent): string | null {
  const exits = openExits(state, world, state.scene.locationId)
  return intent.target !== null && exits.includes(intent.target) ? null : 'there is no open way there'
}

const go: ActionRule = {
  problem(state, world, intent) {
    if (enemiesAt(state, world, state.scene.locationId).length > 0) return 'enemies are in the way'
    return exitProblem(state, world, intent)
  },
  apply(draft, _world, intent, tier) {
    const to = intent.target!
    const facts = move(draft, to)
    if (costly(tier)) facts.push(...alarm(draft, to))
    if (tier === 'critFailure') facts.push(...scrape(draft))
    return facts
  },
}

const sneak: ActionRule = {
  problem: exitProblem,
  apply(draft, _world, intent, tier) {
    if (succeeded(tier)) {
      const facts = move(draft, intent.target!)
      if (tier === 'partial') facts.push(...alarm(draft, intent.target!))
      return facts
    }
    const facts = alarm(draft, draft.scene.locationId)
    if (tier === 'critFailure') facts.push(...scrape(draft))
    return facts
  },
}

const take: ActionRule = {
  problem(state, world, intent) {
    const here = itemsAt(state, world, state.scene.locationId)
    return intent.target !== null && here.includes(intent.target) ? null : 'that is not here to take'
  },
  apply(draft, _world, intent, tier) {
    const item = intent.target!
    const here = draft.scene.locationId
    const facts: Fact[] = []
    if (succeeded(tier)) {
      // A dropped copy is picked up before the authored one.
      const pile = draft.dropped.find((entry) => entry.locationId === here && entry.items.includes(item))
      if (pile) {
        pile.items.splice(pile.items.indexOf(item), 1)
        draft.dropped = draft.dropped.filter((entry) => entry.items.length > 0)
      } else {
        const flag = takenFlag(here, item)
        draft.flags[flag] = (draft.flags[flag] ?? 0) + 1
      }
      draft.player.items.push(item)
      facts.push({ kind: 'itemGained', item })
    }
    if (costly(tier)) facts.push(...alarm(draft, here))
    if (tier === 'critFailure') facts.push(...scrape(draft))
    return facts
  },
}

const useItem: ActionRule = {
  problem(state, world, intent) {
    if (intent.item === null || !state.player.items.includes(intent.item)) return 'you are not carrying that'
    const use = world.items[intent.item]?.use
    if (!use) return 'that cannot be used'
    if (intent.target !== null) return 'that cannot be used on anything else'
    const heals = use.heal > 0 && state.player.hp < HP_MAX
    const buysTime = use.tide > 0 && state.dive !== null
    return heals || buysTime ? null : 'it would do nothing now'
  },
  apply(draft, world, intent, tier) {
    const item = intent.item!
    const use = world.items[item].use!
    const facts: Fact[] = []
    if (succeeded(tier)) {
      const percent = tier === 'partial' ? USE_ITEM_PARTIAL_PERCENT : 100
      facts.push({ kind: 'itemUsed', item })
      facts.push(...heal(draft, Math.floor((use.heal * percent) / 100)))
      const tide = Math.floor((use.tide * percent) / 100)
      if (draft.dive && tide > 0) {
        draft.dive.tide += tide
        facts.push({ kind: 'tide', amount: tide })
      }
    }
    // Kept after a critical success, and after a plain failure that did nothing.
    if (tier !== 'critSuccess' && tier !== 'failure') {
      draft.player.items.splice(draft.player.items.indexOf(item), 1)
      facts.push({ kind: 'itemLost', item })
    }
    if (costly(tier)) facts.push(...alarm(draft, draft.scene.locationId))
    return facts
  },
}

const investigate: ActionRule = {
  problem(state, world, intent) {
    const here = state.scene.locationId
    if (intent.target !== null) {
      const present = [
        here,
        ...world.locations[here].npcs,
        ...enemiesAt(state, world, here).map((enemy) => enemy.id),
        ...itemsAt(state, world, here),
      ]
      if (!present.includes(intent.target)) return 'that is not here'
    }
    return unlearnedClues(state, world, here).length > 0 ? null : 'there is nothing more to learn here'
  },
  apply(draft, world, _intent, tier) {
    const here = draft.scene.locationId
    const facts = unlearnedClues(draft, world, here)
      .slice(0, INVESTIGATE_CLUES[tier])
      .flatMap((clue) => learn(draft, clue))
    if (costly(tier)) facts.push(...alarm(draft, here))
    if (tier === 'critFailure') facts.push(...scrape(draft))
    return facts
  },
}

const talk: ActionRule = {
  problem(state, world, intent) {
    const present = world.locations[state.scene.locationId].npcs
    return intent.target !== null && present.includes(intent.target) ? null : 'they are not here'
  },
  apply(draft, world, intent, tier) {
    const npc = intent.target!
    const facts: Fact[] = []
    const before = draft.attitudes[npc] ?? 0
    const after = Math.min(ATTITUDE_MAX, Math.max(ATTITUDE_MIN, before + TALK_ATTITUDE[tier]))
    if (after !== before) {
      draft.attitudes[npc] = after
      facts.push({ kind: 'attitude', npc, delta: after - before })
    }
    const clue = world.npcs[npc].clue
    if (succeeded(tier) && clue !== null) facts.push(...learn(draft, clue))
    if (tier === 'partial') facts.push(...alarm(draft, draft.scene.locationId))
    return facts
  },
}

const rest: ActionRule = {
  problem(state, world, intent) {
    if (intent.target !== null) return 'rest is not aimed at anything'
    return enemiesAt(state, world, state.scene.locationId).length > 0 ? 'you cannot rest with enemies here' : null
  },
  apply(draft, world, _intent, tier) {
    const here = draft.scene.locationId
    const facts = heal(draft, REST_HEAL[world.locations[here].zone])
    if (costly(tier)) facts.push(...alarm(draft, here))
    return facts
  },
}

export const ACTION_RULES: Partial<Record<Intent['action'], ActionRule>> = {
  go,
  sneak,
  take,
  use_item: useItem,
  investigate,
  talk,
  rest,
}
