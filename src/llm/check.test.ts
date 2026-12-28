// Labelled passages for the narration check. Each names the turn it narrates,
// the prose, and the list a correct extractor would give of it; `bad` is the
// violation it must be caught for. How well the real extractor lists things is
// not tested here.

import { describe, expect, it } from 'vitest'
import { ebbDoors, hushAtWellpoint, threadcallerStation } from '../content/index.ts'
import { applyCommand } from '../sim/commands.ts'
import { createGame } from '../sim/game.ts'
import { buildScene } from '../sim/scene.ts'
import type { Fact, GameState, Intent, Scene } from '../sim/types.ts'
import { checkKeywords, compareFacts, type CheckContext, type ViolationKind } from './check.ts'
import { parseFacts, type ExtractedFacts } from './extract.ts'

function stateAt(scene: Partial<Scene>, items: string[] = ['diversKnife', 'lantern']): GameState {
  const made = createGame(ebbDoors.world, 'check', { might: 2, agility: 2, wits: 3, presence: 1 })
  if (!made.ok) throw new Error(made.reason)
  const state = structuredClone(made.state)
  Object.assign(state.scene, { npcs: [], enemies: [], items: [], exits: [], ...scene })
  state.player.items = items
  return state
}

function context(before: GameState, after: GameState, intent: Partial<Intent>, facts: Fact[], told: string[] = []): CheckContext {
  const turn = {
    turn: 3,
    intent: { action: 'attack' as const, target: null, item: null, ...intent },
    tier: 'success' as const,
    roll: 20,
    chance: 66,
    danger: 'normal' as const,
    facts,
  }
  return { content: ebbDoors, before, after, turn, told }
}

const cellar = (patch: Partial<Scene> = {}): GameState =>
  stateAt({ locationId: 'lowNet', exits: ['lowSill', 'lowWell'], enemies: [{ id: 'siltCrab', hits: 1 }], items: ['pryBar'], ...patch })

const hall = (): GameState => stateAt({ locationId: 'licensingHall', exits: ['steps'], npcs: ['odile', 'bram'], items: ['officeSeal'] })

const TURNS = {
  /** The crab is put down in the Net Cellar. */
  kill: () => context(cellar(), cellar({ enemies: [] }), { target: 'siltCrab' }, [{ kind: 'enemyDown', enemy: 'siltCrab' }]),
  /** The blow misses and the crab hits back. */
  miss: () => context(cellar(), cellar(), { target: 'siltCrab' }, [{ kind: 'damage', who: 'player', amount: 7 }]),
  take: () =>
    context(cellar(), stateAt({ locationId: 'lowNet', exits: ['lowSill', 'lowWell'] }, ['diversKnife', 'lantern', 'pryBar']),
      { action: 'take', target: 'pryBar' }, [{ kind: 'itemGained', item: 'pryBar' }]),
  talk: () => context(hall(), hall(), { action: 'talk', target: 'odile' }, [{ kind: 'attitude', npc: 'odile', delta: 1 }]),
  walk: () =>
    context(stateAt({ locationId: 'steps', exits: ['licensingHall', 'flats'] }), hall(),
      { action: 'go', target: 'licensingHall' }, [{ kind: 'moved', to: 'licensingHall' }]),
  death: () =>
    context(cellar(), stateAt({ locationId: 'flameHouse', exits: ['steps'], npcs: ['pell'] }, ['lantern']),
      { target: 'siltCrab' }, [{ kind: 'died' }, { kind: 'itemLost', item: 'diversKnife' }, { kind: 'returned', at: 'flameHouse' }]),
}

interface Sample {
  label: string
  turn: keyof typeof TURNS
  prose: string
  says?: Partial<ExtractedFacts>
  bad?: ViolationKind
}

const SAMPLES: Sample[] = [
  // --- Good ---------------------------------------------------------------
  { label: 'a kill', turn: 'kill', prose: 'You drive the knife under the shell and the silt crab folds into the mud. Nets drip around you.', says: { died: ['silt crab'] } },
  { label: 'aliases', turn: 'kill', prose: 'Your blade finds the gap. The crab stops moving, and the cellar goes quiet.', says: { died: ['the crab'], actors: ['crab'] } },
  { label: 'a lost crewmate from memory', turn: 'kill', prose: 'The silt crab lies still. Ness would have said something dry about your footwork.', says: { died: ['silt crab'] } },
  { label: 'the crewmate by surname', turn: 'miss', prose: 'You swing wide. Arrow always told you to watch the claws, and the claws open your sleeve.', says: { actors: ['silt crab'] } },
  { label: 'a miss', turn: 'miss', prose: 'The silt crab lifts out of the sand and catches your arm. Your breath goes short.', says: { actors: ['the silt crab'] } },
  { label: 'exits and things that are there', turn: 'miss', prose: 'The crab clacks between you and the pry bar. Behind you the Low Sill; ahead, the Salt Well.', says: { actors: ['crab'] } },
  { label: 'ordinary words that are also aliases', turn: 'miss', prose: 'You hold the line as well as you can, but the key thing is that the crab is faster.', says: { actors: ['crab'] } },
  { label: 'steps that are not the Steps', turn: 'miss', prose: 'Your steps suck at the mud and the crab hears every one.', says: { actors: ['crab'] } },
  { label: 'what you only might do', turn: 'miss', prose: 'Stay here much longer and the water will come before you die of anything else. The crab waits.', says: { actors: ['crab'] } },
  { label: 'the item taken', turn: 'take', prose: 'You lift the pry bar from the nets. It is cold, notched and heavier than it looks.', says: { gained: ['pry bar'] } },
  { label: 'the item by another name', turn: 'take', prose: 'The crowbar comes free with a wet sigh.', says: { gained: ['a crowbar'] } },
  { label: 'the door you are behind', turn: 'take', prose: 'Nothing behind the Low Door was meant to be kept, you think, and take the bar.', says: { gained: ['bar'] } },
  { label: 'a person who is there', turn: 'talk', prose: 'Odile Marsh sets down her pen and, for once, looks at you as if you might be right.', says: { actors: ['Odile Marsh'] } },
  { label: 'a title and a bystander', turn: 'talk', prose: 'The registrar listens. Across the counter Tolley brushes his sleeve and pretends not to.', says: { actors: ['the registrar', 'Tolley'] } },
  { label: 'arriving', turn: 'walk', prose: 'You climb from the Steps into the Licensing Hall, where the queue has not moved since morning.', says: { endsAt: 'the Licensing Hall' } },
  { label: 'arriving by another name', turn: 'walk', prose: 'Warm air and the smell of ink: the office. Odile does not look up.', says: { endsAt: 'the office', actors: ['Odile'] } },
  { label: 'death and return', turn: 'death', prose: 'The water closes and you die there. Then tallow smoke, a pallet, and Pell holding your lantern. Your knife did not come back.', says: { playerDies: true, lost: ['knife'], actors: ['Pell'], endsAt: 'the Flame House' } },

  // --- Bad ----------------------------------------------------------------
  { label: 'an item the world does not have', turn: 'kill', prose: 'Under the crab you find a gold ring and slip it on.', says: { gained: ['gold ring'], died: ['crab'] }, bad: 'item' },
  { label: 'a known item that was not gained', turn: 'kill', prose: 'You kill the crab and pocket the pry bar.', says: { gained: ['pry bar'], died: ['crab'] }, bad: 'item' },
  { label: 'an item from elsewhere', turn: 'kill', prose: 'Something glints in the nets: the Storm Glass.', bad: 'absentName' },
  { label: 'an item lost for nothing', turn: 'miss', prose: 'The claw knocks your knife into the dark water.', says: { lost: ['knife'], actors: ['crab'] }, bad: 'item' },
  { label: 'a death by cold that did not happen', turn: 'miss', prose: 'The frost climbs your arms and you freeze to death beside the bulkhead.', bad: 'wrongDeath' },
  { label: 'a death by no air that did not happen', turn: 'miss', prose: 'The seal gives way, and you asphyxiate before the crab can reach you.', bad: 'wrongDeath' },
  { label: 'freezing that is not dying', turn: 'miss', prose: 'You freeze as the lamp swings round. The crab clacks in the dark.', says: { actors: ['crab'] } },
  { label: 'drowning that did not happen', turn: 'miss', prose: 'The water closes over the step and you are drowned.', bad: 'wrongDeath' },
  { label: 'wet is not drowned', turn: 'miss', prose: 'You are drenched to the collar. The crab clacks in the dark.', says: { actors: ['crab'] } },
  { label: 'a death that did not happen', turn: 'miss', prose: 'The claw closes on your throat and you die in the dark.', bad: 'wrongDeath' },
  { label: 'a death in other words', turn: 'miss', prose: 'The crab drags you under, and that is the last of you.', says: { actors: ['crab'], playerDies: true }, bad: 'wrongDeath' },
  { label: 'suffocating, when you did not', turn: 'miss', prose: 'The air turns foul and you suffocate.', bad: 'wrongDeath' },
  { label: 'burning, when you did not', turn: 'miss', prose: 'The heat closes in and you burn to death.', bad: 'wrongDeath' },
  { label: 'choking, when you did not', turn: 'miss', prose: 'Smoke fills your throat and you choke to death.', bad: 'wrongDeath' },
  { label: 'survival when you died', turn: 'death', prose: 'By some mercy you survive, coughing on the stones.', says: {}, bad: 'wrongDeath' },
  { label: 'a death left out', turn: 'death', prose: 'You stumble and wake in the Flame House, none the worse.', says: { endsAt: 'the Flame House' }, bad: 'wrongDeath' },
  { label: 'the wrong place', turn: 'walk', prose: "You make your way down to Snuffers' Row under the awnings.", bad: 'absentName' },
  { label: 'the wrong place by alias', turn: 'walk', prose: 'You end up in the market instead.', says: { endsAt: 'the market' }, bad: 'place' },
  { label: 'a place the world does not have', turn: 'walk', prose: 'You slip into the Gilded Tavern.', says: { endsAt: 'the Gilded Tavern' }, bad: 'place' },
  { label: 'moving when you stayed', turn: 'miss', prose: 'You scramble up into the well beyond.', says: { endsAt: 'the well' }, bad: 'place' },
  { label: 'an absent person', turn: 'miss', prose: 'Wick Sorrel leans in the doorway, grinning.', bad: 'absentName' },
  { label: 'an absent person by title', turn: 'miss', prose: 'The smuggler tosses you a coin purse and winks.', says: { actors: ['the smuggler', 'crab'] }, bad: 'actor' },
  { label: 'a stranger from nowhere', turn: 'talk', prose: 'A sailor shoulders in and shouts you down.', says: { actors: ['a sailor'] }, bad: 'actor' },
  { label: 'a lost crewmate who acts', turn: 'miss', prose: 'Ness steps out of the dark and hauls you clear.', says: { actors: ['Ness', 'crab'] }, bad: 'actor' },
  { label: 'an absent creature', turn: 'miss', prose: 'A mirror eel uncoils from the roof.', bad: 'absentName' },
  { label: 'an invented kill', turn: 'miss', prose: 'With one blow you split the shell and the crab is dead.', says: { died: ['crab'] }, bad: 'kill' },
  { label: 'a person killed', turn: 'talk', prose: 'Bram Tolley clutches his chest and drops dead.', says: { actors: ['Bram Tolley'], died: ['Bram Tolley'] }, bad: 'kill' },
  { label: 'an empty passage', turn: 'miss', prose: '   ', bad: 'empty' },
  { label: 'a passage that runs on', turn: 'miss', prose: 'mud '.repeat(250), bad: 'tooLong' },
]

const NOTHING: ExtractedFacts = { gained: [], lost: [], actors: [], endsAt: null, died: [], playerDies: false }

describe('labelled passages', () => {
  it('has at least thirty, good and bad', () => {
    expect(SAMPLES.filter((sample) => sample.bad).length).toBeGreaterThanOrEqual(15)
    expect(SAMPLES.filter((sample) => !sample.bad).length).toBeGreaterThanOrEqual(15)
  })

  it.each(SAMPLES)('$label', ({ turn, prose, says, bad }) => {
    const made = TURNS[turn]()
    const keywords = checkKeywords(prose, made)
    // As the game does it: the list is only asked for when the keywords pass.
    const found = keywords.length > 0 ? keywords : compareFacts({ ...NOTHING, ...says }, made)
    if (bad === undefined) expect(found).toEqual([])
    else expect(found.map((violation) => violation.kind)).toContain(bad)
  })
})

describe('what the history allows', () => {
  it('lets a name from the recent prose or summary be said again', () => {
    const made = TURNS.miss()
    const prose = 'You think of what Wick Sorrel charged you for that lamp.'
    expect(checkKeywords(prose, made)).toHaveLength(1)
    expect(checkKeywords(prose, { ...made, told: ['Wick Sorrel is now friendly to you.'] })).toEqual([])
  })
})

describe('the one who answers', () => {
  const { world } = threadcallerStation
  const prose = 'Somewhere far down the line, Ansel is still listening.'
  const rest = { type: 'intent', intent: { action: 'rest', target: null, item: null }, confirmed: true } as const

  function named(locationId: string, index: number, ...flags: string[]): string[] {
    const made = createGame(world, 'check', { might: 2, agility: 2, wits: 3, presence: 1 })
    if (!made.ok) throw new Error(made.reason)
    const before = made.state
    before.beat = { index, freeTurns: 0 }
    for (const flag of flags) before.flags[flag] = 1
    buildScene(before, world, locationId)
    const applied = applyCommand(before, world, rest)
    if (!applied.result.ok) throw new Error(applied.result.reason)
    const context = { content: threadcallerStation, before, after: applied.state, turn: applied.result.turn!, told: [] }
    return checkKeywords(prose, context).map((violation) => violation.kind)
  }

  it('cannot be named at the first turn', () => {
    expect(named('sleepPod', 0)).toEqual(['absentName'])
  })

  it('can be named once found in the Answering Room', () => {
    expect(named('answeringRoom', 4, 'sides:open')).toEqual([])
  })
})

describe('the one who wrote', () => {
  const { world } = hushAtWellpoint
  const prose = 'You can all but see Nan bent over her inkwell.'
  const rest = { type: 'intent', intent: { action: 'rest', target: null, item: null }, confirmed: true } as const

  function named(locationId: string, index: number, ...flags: string[]): string[] {
    const made = createGame(world, 'check', { might: 2, agility: 2, wits: 3, presence: 1 })
    if (!made.ok) throw new Error(made.reason)
    const before = made.state
    before.beat = { index, freeTurns: 0 }
    for (const flag of flags) before.flags[flag] = 1
    buildScene(before, world, locationId)
    const applied = applyCommand(before, world, rest)
    if (!applied.result.ok) throw new Error(applied.result.reason)
    const context = { content: hushAtWellpoint, before, after: applied.state, turn: applied.result.turn!, told: [] }
    return checkKeywords(prose, context).map((violation) => violation.kind)
  }

  it('cannot be named at the first turn', () => {
    expect(named('oldJetty', 0)).toEqual(['absentName'])
  })

  it('can be named once found in the Tally Room', () => {
    expect(named('tallyRoom', 4, 'sides:open')).toEqual([])
  })
})

describe('the extracted list', () => {
  it.each([
    'not json',
    '[]',
    '{}',
    JSON.stringify({ ...NOTHING, gained: 'ring' }),
    JSON.stringify({ ...NOTHING, actors: [1] }),
    JSON.stringify({ ...NOTHING, endsAt: 4 }),
    JSON.stringify({ ...NOTHING, playerDies: 'no' }),
    JSON.stringify({ ...NOTHING, died: Array(50).fill('crab') }),
  ])('refuses %s', (text) => {
    expect(parseFacts(text)).toBeNull()
  })

  it('reads a well-formed one', () => {
    expect(parseFacts(JSON.stringify(NOTHING))).toEqual(NOTHING)
  })
})
