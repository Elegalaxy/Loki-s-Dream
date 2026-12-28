// The content must hang together: every id resolves, every place and beat can be
// reached, no two things share a name, the bible names nothing unknown, and each
// world plays through to each of its endings. Every world, finished or not, gets
// the same tests.

import { describe, expect, it } from 'vitest'
import { applyCommand } from '../sim/commands.ts'
import { createGame } from '../sim/game.ts'
import { openExits } from '../sim/place.ts'
import { createRng, nextInt } from '../sim/rng.ts'
import { LABEL_KEYS, STATS, type GameState, type LabelKey, type WorldDef } from '../sim/types.ts'
import { drafts, ebbDoors, worlds, type WorldContent } from './index.ts'

/** A decision between two ways: the flags, where each is taken, and how many beats have fired once it is owed. */
interface Choice {
  options: { id: string; flag: string; place: string }[]
  from: number
}

/** What differs from world to world. */
interface Expected {
  rooms: Record<string, number>
  /** Ending option ids. */
  endings: string[]
  /** The side, taken in one of two places, then the last decision of the story. */
  side: Choice
  last: Choice
  /** The job that must be done, with no alternative. */
  job: string
}

const EXPECTED: Record<string, Expected> = {
  ebbDoors: {
    rooms: { lowDoor: 3, tollDoor: 3, wrongwayDoor: 3, lanternDoor: 3, lastDoor: 3 },
    endings: ['closeDoor', 'openDoor', 'claimDoor'],
    side: {
      from: 4,
      options: [
        { id: 'sideRegistrar', flag: 'side:registrar', place: 'licensingHall' },
        { id: 'sideSmuggler', flag: 'side:smuggler', place: 'snuffersRow' },
      ],
    },
    last: {
      from: 5,
      options: [
        { id: 'rescueNess', flag: 'ness:rescued', place: 'lampHollow' },
        { id: 'leaveNess', flag: 'ness:left', place: 'lampHollow' },
      ],
    },
    job: 'debt:worked',
  },
  emberedSpire: {
    rooms: { crackedShaft: 3, deadFurnace: 3, choirVents: 3, ashenStair: 4, theMouth: 3 },
    endings: ['lull', 'wake', 'dream'],
    side: {
      from: 4,
      options: [
        { id: 'sideCouncil', flag: 'side:council', place: 'hangingCathedral' },
        { id: 'sideClimb', flag: 'side:climb', place: 'sootMarket' },
      ],
    },
    last: {
      from: 5,
      options: [
        { id: 'bringDown', flag: 'ilven:down', place: 'engineLoft' },
        { id: 'letClimb', flag: 'ilven:climbing', place: 'engineLoft' },
      ],
    },
    job: 'pass:earned',
  },
  threadcallerStation: {
    rooms: { supplyArm: 3, musterDeck: 3, archiveBay: 3, antennaMast: 4, farLattice: 3 },
    endings: ['hangUp', 'leaveOpen', 'goAcross'],
    side: {
      from: 4,
      options: [
        { id: 'sideOffice', flag: 'side:office', place: 'listeningPost' },
        { id: 'sideHabitats', flag: 'side:habitats', place: 'salvageCamp' },
      ],
    },
    last: {
      from: 5,
      options: [
        { id: 'relieve', flag: 'ansel:relieved', place: 'answeringRoom' },
        { id: 'letAnswer', flag: 'ansel:answering', place: 'answeringRoom' },
      ],
    },
    job: 'name:struck',
  },
  hushAtWellpoint: {
    rooms: { shoreDrain: 3, saltingHouse: 3, greypool: 3, vaults: 4, strand: 3 },
    endings: ['keepMute', 'climbBack', 'tellAll'],
    side: {
      from: 4,
      options: [
        { id: 'sideCouncil', flag: 'side:council', place: 'postOffice' },
        { id: 'sideBrethren', flag: 'side:brethren', place: 'chapel' },
      ],
    },
    last: {
      from: 5,
      options: [
        { id: 'hersSlip', flag: 'slip:hers', place: 'tallyRoom' },
        { id: 'yoursSlip', flag: 'slip:yours', place: 'tallyRoom' },
      ],
    },
    job: 'basket:carried',
  },
}

describe.each([...worlds, ...drafts].map((content) => [content.world.id, content] as const))('%s', (id, content) => {
  suite(content, EXPECTED[id])
})

function suite({ world, story, bible, factions }: WorldContent, expected: Expected): void {
const exitsOf = (w: WorldDef, id: string) => w.locations[id].exits
/** Everything with a display name, and the other words the player may use for it. */
const named = [
  ...Object.values(world.locations),
  ...Object.values(world.doors),
  ...Object.values(world.npcs),
  ...Object.values(world.enemies),
  ...Object.values(world.items),
]
const bare = (name: string): string => name.toLowerCase().replace(/^the /, '')

describe('the ids', () => {
  it('match their keys', () => {
    for (const table of [world.locations, world.npcs, world.enemies, world.items, world.skills, world.clues, world.doors, world.endings]) {
      for (const [key, entry] of Object.entries(table)) expect(entry.id).toBe(key)
    }
    expect(new Set(world.options.map((option) => option.id)).size).toBe(world.options.length)
    expect(new Set(world.beats.map((beat) => beat.id)).size).toBe(world.beats.length)
  })

  it('all resolve', () => {
    const has = (table: object, id: string): void => expect(Object.keys(table), id).toContain(id)
    const beatIds = world.beats.map((beat) => beat.id)
    has(world.locations, world.startLocationId)
    has(world.locations, world.respawnLocationId)
    for (const item of [...world.startItems, ...world.survivalRewards.modest, ...world.survivalRewards.mythic]) has(world.items, item)
    for (const place of Object.values(world.locations)) {
      for (const exit of place.exits) has(world.locations, exit.to)
      for (const id of place.npcs) has(world.npcs, id)
      for (const id of Object.keys(place.npcWhen ?? {})) expect(place.npcs).toContain(id)
      for (const id of place.enemies) has(world.enemies, id)
      for (const id of place.items) has(world.items, id)
      for (const id of place.clues) has(world.clues, id)
      if (place.doorId !== null) has(world.doors, place.doorId)
      expect(place.zone === 'dive').toBe(place.doorId !== null)
    }
    for (const npc of Object.values(world.npcs)) if (npc.clue !== null) has(world.clues, npc.clue)
    for (const beat of world.beats) if (beat.closesDoor !== null) has(world.doors, beat.closesDoor)
    for (const option of world.options) {
      has(world.locations, option.locationId)
      if (option.beat !== null) expect(beatIds).toContain(option.beat)
      if (option.ending !== null) has(world.endings, option.ending)
      const { action, target } = option.intent
      if (action === 'go') expect(exitsOf(world, option.locationId).map((exit) => exit.to)).toContain(target)
      if (action === 'talk') expect(world.locations[option.locationId].npcs).toContain(target)
      if (action === 'attack') expect(world.locations[option.locationId].enemies).toContain(target)
    }
  })

  it('has words for every beat, decision and ending', () => {
    expect(Object.keys(story.beats).sort()).toEqual(world.beats.map((beat) => beat.id).sort())
    const decisions = world.options.flatMap((option) => (option.setsFlag === null ? [] : [option.setsFlag]))
    expect(Object.keys(story.decisions).sort()).toEqual(decisions.sort())
    expect(Object.keys(story.endings).sort()).toEqual(Object.keys(world.endings).sort())
    for (const ending of Object.values(story.endings)) {
      for (const part of ending.parts) {
        expect(part.otherwise).not.toBe('')
        for (const { flag } of part.cases) expect(decisions).toContain(flag)
      }
    }
  })
})

describe('the map', () => {
  it('reaches every location, meeting every beat trigger in order', () => {
    // Only the flags that earlier beats and their choices set may open the way to the next one.
    const flags = new Set<string>()
    const reachable = (): Set<string> => {
      const seen = new Set([world.startLocationId])
      for (const id of seen) {
        for (const exit of exitsOf(world, id)) if (exit.requiresFlag === null || flags.has(exit.requiresFlag)) seen.add(exit.to)
      }
      return seen
    }
    for (const beat of world.beats) {
      if (beat.trigger.locationId !== null) expect([...reachable()], beat.id).toContain(beat.trigger.locationId)
      if (beat.trigger.flag !== null) expect([...flags], beat.id).toContain(beat.trigger.flag)
      for (const flag of beat.sets) flags.add(flag)
      const fired = world.beats.slice(0, world.beats.indexOf(beat) + 1).map((entry) => entry.id)
      for (const option of world.options) {
        if (option.setsFlag === null || option.beat === null || !fired.includes(option.beat)) continue
        if (reachable().has(option.locationId)) flags.add(option.setsFlag)
      }
    }
    expect([...reachable()].sort()).toEqual(Object.keys(world.locations).sort())
  })

  it('gives every location an exit that no flag guards', () => {
    for (const place of Object.values(world.locations)) {
      expect(place.exits.some((exit) => exit.requiresFlag === null), place.id).toBe(true)
    }
  })

  it('never closes a door that a decision or an ending waits behind', () => {
    const closed = world.beats.flatMap((beat) => (beat.closesDoor === null ? [] : [beat.closesDoor]))
    for (const option of world.options) {
      if (option.setsFlag === null && option.ending === null) continue
      expect(closed).not.toContain(world.locations[option.locationId].doorId)
    }
  })

  it('has its doors and rooms, with hard and extreme checks further in', () => {
    const rooms = Object.keys(world.doors).map(
      (door) => [door, Object.values(world.locations).filter((place) => place.doorId === door).length] as const,
    )
    expect(Object.fromEntries(rooms)).toEqual(expected.rooms)
    const difficulties = new Set(Object.values(world.locations).map((place) => place.difficulty))
    expect([...difficulties]).toEqual(expect.arrayContaining(['hard', 'extreme']))
  })

  it('gives a reason only for a way that can be shut', () => {
    const exits = Object.values(world.locations).flatMap((location) => location.exits)
    const flags = new Set([
      ...world.beats.flatMap((beat) => [...beat.sets, ...(beat.closesDoor === null ? [] : [`closed:${beat.closesDoor}`])]),
      ...world.options.flatMap((option) => (option.setsFlag === null ? [] : [option.setsFlag])),
    ])
    for (const [to, lock] of Object.entries(story.locks)) {
      const doorId = world.locations[to].doorId
      const closes = world.beats.some((beat) => beat.closesDoor !== null && beat.closesDoor === doorId)
      expect(closes || exits.some((exit) => exit.to === to && exit.requiresFlag !== null), to).toBe(true)
      expect(flags, to).toContain(lock.knownWhen)
      for (const { flag } of lock.cases) expect(flags, to).toContain(flag)
    }
  })

  it('offers the three endings under three archetypes', () => {
    const endings = world.options.filter((option) => option.ending !== null)
    expect(endings.map((option) => option.id)).toEqual(expected.endings)
    expect(new Set(endings.map((option) => option.ending)).size).toBe(3)
    expect(new Set(endings.map((option) => option.archetype)).size).toBe(3)
  })
})

describe('the names', () => {
  it('give no alias to two things', () => {
    const owners = new Map<string, string>()
    for (const thing of named) {
      for (const word of new Set([thing.name, ...thing.aliases].map(bare))) {
        expect(owners.get(word), `${word}: ${thing.id}`).toBeUndefined()
        owners.set(word, thing.id)
      }
      expect(thing.aliases.length, thing.id).toBeGreaterThan(0)
    }
  })

  it('all have an entry in the bible, which is about the planned size', () => {
    const lower = bible.toLowerCase()
    for (const thing of named) expect(lower, thing.id).toContain(bare(thing.name))
    // About four characters to a token: 3,000 to 4,000 tokens.
    expect(bible.length).toBeGreaterThan(12_000)
    expect(bible.length).toBeLessThan(16_000)
  })

  it('are the only proper names in the bible', () => {
    // A possessive is the same name, in the data as in the prose.
    const stem = (word: string): string => word.replace(/['’]s?$/, '').replace(/[^A-Za-z'’]/g, '')
    const known = new Set(
      [
        world.name,
        ...factions,
        ...named.flatMap((thing) => [thing.name, ...thing.aliases]),
        ...[...Object.values(world.skills), ...world.ranks].map((entry) => entry.name),
      ].flatMap((name) => name.split(' ').map(stem)),
    )
    const unknown: string[] = []
    for (const line of bible.split('\n')) {
      if (line.startsWith('#')) continue
      // A capital at the start of a sentence, a quote or a list entry says nothing.
      for (const sentence of line.replace(/^- /, '').split(/[.!?:]\s+|"/)) {
        for (const word of sentence.trim().split(/\s+/).slice(1)) {
          const clean = stem(word)
          if (/^[A-Z]/.test(clean) && !known.has(clean)) unknown.push(clean)
        }
      }
    }
    expect(unknown).toEqual([])
    for (const [, name] of bible.matchAll(/^- ([^:]+):/gm)) {
      expect(named.map((thing) => bare(thing.name)), name).toContain(bare(name))
    }
  })
})

describe('the labels', () => {
  it('use only the slots their choice can fill', () => {
    const slot = (key: LabelKey): string | null => (key === 'defend' || key === 'rest' ? null : key === 'use' ? 'item' : 'target')
    for (const key of LABEL_KEYS) {
      expect(world.labels[key].length, key).toBeGreaterThan(0)
      for (const template of world.labels[key]) {
        const slots = [...template.matchAll(/\{(\w+)\}/g)].map((match) => match[1])
        for (const used of slots) expect(used, template).toBe(slot(key))
      }
    }
  })
})

// --- Playing the real world -------------------------------------------------

function start(seed: string): GameState {
  const made = createGame(world, seed, { might: 2, agility: 3, wits: 1, presence: 2 })
  if (!made.ok) throw new Error(made.reason)
  return made.state
}

function send(state: GameState, command: unknown): GameState {
  const applied = applyCommand(state, world, command)
  if (!applied.result.ok) throw new Error(`${JSON.stringify(command)}: ${applied.result.reason}`)
  return applied.state
}

/** Spends whatever a level has earned, so later turns play like a real game. */
function levelUp(state: GameState): GameState {
  let next = state
  while (next.player.points > 0) {
    const stat = STATS.find((name) => next.player.stats[name] < 5)
    if (!stat) break
    next = send(next, { type: 'spendPoint', stat })
  }
  for (const skill of Object.keys(world.skills)) {
    if (next.player.skillPicks > 0 && !next.player.skills.includes(skill)) next = send(next, { type: 'learnSkill', skill })
  }
  return next
}

function sound(state: GameState): void {
  if (state.phase !== 'play') return
  const { options, locationId } = state.scene
  expect(options.length, locationId).toBeGreaterThanOrEqual(3)
  for (const option of options) expect(option.label).not.toMatch(/[{}]|undefined/)
}

/** The first step on a shortest open way, or null when there is none. */
function stepToward(state: GameState, goal: string): string | null {
  const from = new Map<string, string>()
  const queue = [state.scene.locationId]
  for (const id of queue) {
    for (const exit of exitsOf(world, id)) {
      if (exit.requiresFlag !== null && !state.flags[exit.requiresFlag]) continue
      if (exit.to === state.scene.locationId || from.has(exit.to)) continue
      from.set(exit.to, id)
      queue.push(exit.to)
    }
  }
  if (!from.has(goal)) return null
  let step = goal
  while (from.get(step) !== state.scene.locationId) step = from.get(step)!
  return step
}

/** Heads for the next beat, takes the decisions it meets, and ends the story one chosen way. */
function playTo(ending: string, seed: string, side: Choice['options'][number]): GameState {
  let state = start(seed)
  // The other side's choice is left alone when it comes up first.
  const refused = expected.side.options.filter((entry) => entry.id !== side.id).map((entry) => `a:${entry.id}`)
  const taken = (choice: Choice): boolean => choice.options.some((entry) => state.flags[entry.flag])
  const wanted = world.options.find((option) => option.ending === ending)!
  for (let turn = 0; turn < 600 && state.phase === 'play'; turn += 1) {
    state = levelUp(state)
    sound(state)
    const { options, enemies, exits } = state.scene
    if (world.options.some((o) => o.ending !== null && options.some((x) => x.id === `a:${o.id}`))) {
      // All three are there to pick from, every time.
      for (const id of expected.endings) expect(options.map((o) => o.id)).toContain(`a:${id}`)
      state = send(state, { type: 'choose', optionId: `a:${wanted.id}` })
      continue
    }
    const decision = options.find(
      (o) => !refused.includes(o.id) && world.options.some((w) => `a:${w.id}` === o.id && w.setsFlag !== null),
    )
    if (decision) {
      state = send(state, { type: 'choose', optionId: decision.id })
      continue
    }
    const next = world.beats[state.beat.index]
    // A decision with no alternative is owed as soon as its beat has fired.
    const pending = world.options.find(
      (o) =>
        o.setsFlag !== null &&
        !o.excludes &&
        !state.flags[o.setsFlag] &&
        world.beats.findIndex((beat) => beat.id === o.beat) < state.beat.index,
    )
    // A side is owed from its beat on, so go and take it before anything else.
    const unsided = state.beat.index >= expected.side.from && !taken(expected.side)
    // The last decision stays owed from its beat on, however the player left the room.
    const unsettled = state.beat.index >= expected.last.from && !taken(expected.last)
    const goal = pending
      ? pending.locationId
      : unsided
        ? side.place
        : unsettled
          ? expected.last.options[0].place
          : next
            ? next.trigger.locationId!
            : wanted.locationId
    const step = stepToward(state, goal)
    const heal = state.player.items.find((id) => (world.items[id].use?.heal ?? 0) > 0)
    let intent: unknown
    if (heal && state.player.hp < 60) intent = { action: 'use_item', target: null, item: heal }
    else if (step !== null && exits.includes(step)) {
      intent = { action: enemies.length > 0 ? 'sneak' : 'go', target: step, item: null }
    } else intent = { action: enemies.length > 0 ? 'defend' : 'rest', target: null, item: null }
    state = send(state, { type: 'intent', intent, confirmed: true })
  }
  return state
}

describe('the real world in play', () => {
  it.runIf(world.id === ebbDoors.world.id)('never moves past the debt job by waiting in the city', () => {
    let state = start('waiting')
    state.beat = { index: 2, freeTurns: 0 }
    state.flags['crew:lost'] = 1
    state.flags['debt:owed'] = 1
    for (let turn = 0; turn < 60; turn += 1) {
      state = send(state, { type: 'intent', intent: { action: 'rest', target: null, item: null }, confirmed: true })
    }
    expect(state.turn).toBe(60)
    expect(state.beat.index).toBe(2)
    expect(state.flags['door:forced']).toBeUndefined()
    expect(openExits(state, world, 'flats')).toContain('tollArch')
    expect(openExits(state, world, 'flats')).not.toContain('wrongPorch')
  })

  it.runIf(world.id === ebbDoors.world.id)('never brings the lantern beat to a player waiting in the city', () => {
    let state = start('waiting')
    state.beat = { index: 4, freeTurns: 0 }
    Object.assign(state.flags, { 'crew:lost': 1, 'debt:owed': 1, 'debt:worked': 1, 'door:forced': 1, 'sides:open': 1 })
    for (let turn = 0; turn < 60; turn += 1) {
      state = send(state, { type: 'intent', intent: { action: 'rest', target: null, item: null }, confirmed: true })
    }
    expect(state.turn).toBe(60)
    expect(state.beat.index).toBe(4)
    expect(state.flags['lantern:found']).toBeUndefined()
    expect(openExits(state, world, 'flats')).toContain('lampStairs')
    expect(openExits(state, world, 'flats')).not.toContain('lastThreshold')
  })

  // The last beat may come early: its endings are still only at the end of its dive.
  it('lets no earlier dive be skipped by waiting', () => {
    const diving = world.beats.slice(0, -1).filter(({ trigger }) => world.locations[trigger.locationId!].zone === 'dive')
    expect(diving.length).toBeGreaterThanOrEqual(3)
    for (const beat of diving) expect(beat.waits, beat.id).toBe(true)
  })

  it('survives random choices and free actions for many seeds', () => {
    const places = new Set<string>()
    for (let seed = 0; seed < 60; seed += 1) {
      const rng = createRng(`random:${seed}`).scene
      let state = start(`seed-${seed}`)
      for (let turn = 0; turn < 250 && state.phase === 'play'; turn += 1) {
        state = levelUp(state)
        sound(state)
        places.add(state.scene.locationId)
        const { options } = state.scene
        state = send(state, { type: 'choose', optionId: options[nextInt(rng, 0, options.length - 1)].id })
      }
    }
    // Wandering at random gets well into the doors.
    expect(places.size).toBeGreaterThan(12)
  }, 60_000)

  it.each(Object.keys(world.endings))('can be played to the ending "%s"', (ending) => {
    for (let seed = 0; seed < 10; seed += 1) {
      const side = expected.side.options[seed % 2]
      const state = playTo(ending, `${ending}-${seed}`, side)
      expect(state.ending, `seed ${seed}`).toBe(ending)
      expect(state.beat.index).toBe(world.beats.length)
      expect(state.flags[side.flag]).toBe(1)
      expect(expected.last.options.some((entry) => state.flags[entry.flag] === 1)).toBe(true)
      expect(state.flags[expected.job]).toBe(1)
    }
  }, 60_000)
})
}
