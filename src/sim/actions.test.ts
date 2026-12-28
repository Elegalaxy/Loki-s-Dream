import { describe, expect, it } from 'vitest'
import { assess } from './assess.ts'
import { chanceFor, tierFor } from './checks.ts'
import { applyCommand } from './commands.ts'
import { TEST_STATS, TEST_WORLD } from './fixtures.ts'
import { createGame } from './game.ts'
import { buildScene } from './scene.ts'
import { alarmFlag, itemsAt } from './place.ts'
import { planAction } from './plan.ts'
import { stateHash } from './hash.ts'
import { createRng, nextInt } from './rng.ts'
import { TIERS, type Fact, type GameState, type Intent, type Tier, type TurnResult } from './types.ts'

const intent = (action: Intent['action'], patch: Partial<Intent> = {}): Intent => ({
  action,
  target: null,
  item: null,
  ...patch,
})

function game(at = 'quay', patch: (state: GameState) => void = () => {}): GameState {
  const made = createGame(TEST_WORLD, 'actions', TEST_STATS)
  if (!made.ok) throw new Error(made.reason)
  // The story is played out here; beats are tested in beats.test.ts.
  made.state.beat.index = TEST_WORLD.beats.length
  patch(made.state)
  buildScene(made.state, TEST_WORLD, at)
  return made.state
}

/** Sets the check stream so that the next roll lands on the wanted tier. */
function force(state: GameState, action: Intent, tier: Tier): void {
  const chance = chanceFor(state, TEST_WORLD, action)
  for (let i = 0; i < 5000; i += 1) {
    const stream = createRng(`force:${i}`).check
    if (tierFor(nextInt({ ...stream }, 1, 100), chance) === tier) {
      state.rng.check = stream
      return
    }
  }
  throw new Error(`no roll gives ${tier} at chance ${chance}`)
}

function deepFreeze<T>(value: T): T {
  if (typeof value === 'object' && value !== null) {
    Object.values(value).forEach(deepFreeze)
    Object.freeze(value)
  }
  return value
}

function run(state: GameState, action: Intent, tier: Tier): { before: GameState; after: GameState; turn: TurnResult } {
  force(state, action, tier)
  const before = structuredClone(state)
  const { state: after, result } = applyCommand(deepFreeze(state), TEST_WORLD, {
    type: 'intent',
    intent: action,
    confirmed: false,
  })
  if (!result.ok || !result.turn) throw new Error('the action was refused')
  expect(result.turn.tier).toBe(tier)
  return { before, after, turn: result.turn }
}

/**
 * Replays the facts over the old state. The result must equal the new state in
 * everything but bookkeeping: the turn count, streams, log, the scene (derived
 * from the rest), the flags counting taken items and the alarm the check spent.
 */
function expectFactsToExplain(before: GameState, after: GameState, facts: Fact[]): void {
  const expected = structuredClone(before)
  delete expected.flags[alarmFlag(before.scene.locationId)]
  let location = before.scene.locationId
  for (const fact of facts) {
    if (fact.kind === 'status') throw new Error('no status changes outside combat')
    if (fact.kind === 'xp') {
      expected.player.xp += fact.amount
      continue
    }
    if (fact.kind === 'damage') expected.player.hp -= fact.amount
    else if (fact.kind === 'heal') expected.player.hp += fact.amount
    else if (fact.kind === 'itemGained') expected.player.items.push(fact.item)
    else if (fact.kind === 'itemLost') expected.player.items.splice(expected.player.items.indexOf(fact.item), 1)
    else if (fact.kind === 'moved') location = fact.to
    else if (fact.kind === 'attitude') expected.attitudes[fact.npc] += fact.delta
    else if (fact.kind === 'learned') expected.flags[`clue:${fact.clue}`] = 1
    else if (fact.kind === 'tide') expected.dive!.tide += fact.amount
    else if (fact.kind !== 'itemUsed' && fact.kind !== 'complication') throw new Error(`unexpected fact ${fact.kind}`)
  }
  const alarms = Object.keys(after.flags).filter((flag) => flag.startsWith('alarm:') && !expected.flags[flag])
  expect(alarms.length).toBe(facts.filter((fact) => fact.kind === 'complication').length)
  for (const flag of alarms) expected.flags[flag] = 1
  for (const [flag, count] of Object.entries(after.flags)) {
    if (flag.startsWith('taken:')) expected.flags[flag] = count
    // A repeatable check marks what it has paid for, and only when it paid.
    if (flag.startsWith('xp:') && facts.some((fact) => fact.kind === 'xp')) expected.flags[flag] = count
  }

  expect(after.scene.locationId).toBe(location)
  const { turn, rng, log, scene, beat } = after
  // Arriving at a door starts its dive and leaving ends it; both follow from the move.
  const dive = location === 'cave' ? (expected.dive ?? after.dive) : null
  expect(after).toEqual({ ...expected, dive, turn, rng, log, scene, beat })
}

/** Every stat at 1 keeps the chance low enough for all five tiers to be rollable. */
function weak(at: string, patch: (state: GameState) => void = () => {}): GameState {
  return game(at, (state) => {
    state.player.stats = { might: 1, agility: 1, wits: 1, presence: 1 }
    patch(state)
  })
}

interface Case {
  name: string
  action: Intent
  setup: () => GameState
}

const hurt = (state: GameState): void => {
  state.player.hp = 50
  state.player.items.push('salve', 'tideGlass')
}
const diving = (state: GameState): void => {
  hurt(state)
  state.dive = { doorId: 'lowDoor', tide: 10, overdue: 0 }
}

const CASES: Case[] = [
  { name: 'go', action: intent('go', { target: 'shed' }), setup: () => weak('quay') },
  { name: 'sneak', action: intent('sneak', { target: 'quay' }), setup: () => weak('cave') },
  { name: 'take', action: intent('take', { target: 'salve' }), setup: () => weak('quay', (state) => { state.player.items = [] }) },
  { name: 'use a salve', action: intent('use_item', { item: 'salve' }), setup: () => weak('quay', hurt) },
  { name: 'use a tide glass', action: intent('use_item', { item: 'tideGlass' }), setup: () => weak('cave', diving) },
  { name: 'investigate', action: intent('investigate'), setup: () => weak('quay') },
  { name: 'talk', action: intent('talk', { target: 'keeper', manner: 'ask' }), setup: () => weak('quay') },
  { name: 'rest', action: intent('rest'), setup: () => weak('quay', hurt) },
]

describe.each(CASES)('$name', ({ action, setup }) => {
  it.each(TIERS)('explains every change with a fact on %s', (tier) => {
    const state = setup()
    const { before, after, turn } = run(state, action, tier)
    expect(after.turn).toBe(before.turn + 1)
    expect(after.log.at(-1)).toEqual(turn)
    expectFactsToExplain(before, after, turn.facts)
    expect(state).toEqual(before)
  })
})

/** Experience is tested in progress.test.ts. */
const kinds = (facts: Fact[]): string[] =>
  facts.filter((fact) => fact.kind !== 'xp').map((fact) => (fact.kind === 'complication' ? fact.what : fact.kind))

describe('effects by tier, from critical success to critical failure', () => {
  const table: [string, Case['action'], Case['setup'], string[][]][] = [
    ['go', CASES[0].action, CASES[0].setup, [['moved'], ['moved'], ['moved', 'alarm'], ['moved', 'alarm'], ['moved', 'alarm', 'damage']]],
    ['sneak', CASES[1].action, CASES[1].setup, [['moved'], ['moved'], ['moved', 'alarm'], ['damage', 'alarm'], ['damage', 'alarm', 'damage']]],
    ['take', CASES[2].action, CASES[2].setup, [['itemGained'], ['itemGained'], ['itemGained', 'alarm'], ['alarm'], ['alarm', 'damage']]],
    ['salve', CASES[3].action, CASES[3].setup, [['itemUsed', 'heal'], ['itemUsed', 'heal', 'itemLost'], ['itemUsed', 'heal', 'itemLost', 'alarm'], ['alarm'], ['itemLost', 'alarm']]],
    ['tide glass', CASES[4].action, CASES[4].setup, [['itemUsed', 'tide', 'tide'], ['itemUsed', 'tide', 'itemLost', 'tide'], ['itemUsed', 'tide', 'itemLost', 'alarm', 'tide'], ['alarm', 'tide'], ['itemLost', 'alarm', 'tide']]],
    ['investigate', CASES[5].action, CASES[5].setup, [['learned', 'learned'], ['learned', 'learned'], ['learned', 'alarm'], ['alarm'], ['alarm', 'damage']]],
    ['talk', CASES[6].action, CASES[6].setup, [['attitude', 'learned'], ['attitude', 'learned'], ['learned', 'alarm'], ['attitude'], ['attitude']]],
    ['rest', CASES[7].action, CASES[7].setup, [['heal'], ['heal'], ['heal', 'alarm'], ['heal', 'alarm'], ['heal', 'alarm']]],
  ]

  it.each(table)('%s', (_name, action, setup, expected) => {
    TIERS.forEach((tier, index) => {
      expect(kinds(run(setup(), action, tier).turn.facts)).toEqual(expected[index])
    })
  })

  it('uses the authored amounts', () => {
    const amount = (facts: Fact[], kind: 'heal' | 'tide'): number[] =>
      facts.flatMap((fact) => (fact.kind === kind ? [fact.amount] : []))
    expect(amount(run(weak('quay', hurt), CASES[3].action, 'success').turn.facts, 'heal')).toEqual([30])
    expect(amount(run(weak('quay', hurt), CASES[3].action, 'partial').turn.facts, 'heal')).toEqual([15])
    // The glass adds two, then the action spends one.
    expect(amount(run(weak('cave', diving), CASES[4].action, 'success').turn.facts, 'tide')).toEqual([2, -1])
    expect(amount(run(weak('quay', hurt), intent('rest'), 'success').turn.facts, 'heal')).toEqual([25])
    const empty = (state: GameState): void => {
      hurt(state)
      state.flags['down:cave:crab'] = 1
      state.flags['down:cave:wraith'] = 1
    }
    expect(amount(run(weak('cave', empty), intent('rest'), 'success').turn.facts, 'heal')).toEqual([15])
  })

  it('moves attitude by the talk table and stops at the limit', () => {
    const delta = (state: GameState, tier: Tier): number => {
      const { after } = run(state, CASES[6].action, tier)
      return after.attitudes.keeper - state.attitudes.keeper
    }
    expect(TIERS.map((tier) => delta(weak('quay'), tier))).toEqual([2, 1, 0, -1, -2])
    expect(delta(weak('quay', (state) => { state.attitudes.keeper = 3 }), 'critSuccess')).toBe(0)
  })

  it('never takes the last HP outside combat', () => {
    const { after } = run(game('quay', (state) => { state.player.hp = 2 }), CASES[5].action, 'critFailure')
    expect(after.player.hp).toBe(1)
  })
})

describe('sneaking past enemies', () => {
  const sneak = intent('sneak', { target: 'quay' })
  const facing = (): GameState => weak('cave')
  const damage = (facts: Fact[]): number[] => facts.flatMap((fact) => (fact.kind === 'damage' ? [fact.amount] : []))

  it('is struck by the strongest on a failure, then raises the alarm', () => {
    const { turn, after } = run(facing(), sneak, 'failure')
    expect(kinds(turn.facts)).toEqual(['damage', 'alarm'])
    // Threat 5 rolls 20 to 40.
    expect(damage(turn.facts)[0]).toBeGreaterThanOrEqual(20)
    expect(damage(turn.facts)[0]).toBeLessThanOrEqual(40)
    expect(after.scene.locationId).toBe('cave')
  })

  it('adds the scrape to a harder blow on a critical failure', () => {
    const [blow, scrape] = damage(run(facing(), sneak, 'critFailure').turn.facts)
    expect(blow).toBeGreaterThanOrEqual(30)
    expect(blow).toBeLessThanOrEqual(60)
    expect(scrape).toBeGreaterThanOrEqual(3)
    expect(scrape).toBeLessThanOrEqual(8)
  })

  it.each(['critSuccess', 'success', 'partial'] as const)('takes no damage on %s', (tier) => {
    expect(damage(run(facing(), sneak, tier).turn.facts)).toEqual([])
  })

  it('costs only the alarm when nothing is there to strike', () => {
    expect(kinds(run(weak('quay'), intent('sneak', { target: 'shed' }), 'failure').turn.facts)).toEqual(['alarm'])
  })

  it('kills as often as the odds say', () => {
    const state = weak('cave', (s) => { s.player.hp = 25 })
    const plan = planAction(state, TEST_WORLD, sneak)
    if (!plan.ok) throw new Error(plan.reason)
    const { dying } = assess(state, TEST_WORLD, sneak, plan.rule)
    expect(dying).toBeGreaterThan(0.05)
    const runs = 20_000
    let deaths = 0
    for (let i = 0; i < runs; i += 1) {
      const { check, damage } = createRng(`sneak:${i}`)
      state.rng.check = check
      state.rng.damage = damage
      const applied = applyCommand(state, TEST_WORLD, { type: 'intent', intent: sneak, confirmed: true })
      if (applied.result.ok && applied.result.turn?.facts.some((fact) => fact.kind === 'died')) deaths += 1
    }
    expect(Math.abs(deaths / runs - dying)).toBeLessThan(0.01)
  }, 30_000)
})

describe('what stays behind', () => {
  it('leaves a taken item gone, and picks a dropped one up', () => {
    const taken = run(game(), CASES[2].action, 'success').after
    expect(itemsAt(taken, TEST_WORLD, 'quay')).toEqual([])

    const dropped = game('shed', (state) => { state.dropped = [{ locationId: 'shed', items: ['salve'] }] })
    const after = run(dropped, intent('take', { target: 'salve' }), 'success').after
    expect(after.dropped).toEqual([])
    expect(after.player.items).toContain('salve')
  })

  it('spends the alarm on the next check there', () => {
    const state = game('quay', (s) => { s.flags[alarmFlag('quay')] = 1 })
    const { after, turn } = run(state, CASES[5].action, 'success')
    // Wits 3 gives 74; one step harder is 59.
    expect(turn.chance).toBe(59)
    expect(after.flags[alarmFlag('quay')]).toBeUndefined()
  })

  it('takes a chosen option', () => {
    const state = game()
    state.scene.options = [
      { id: 'a', archetype: 'exploratory', intent: intent('investigate'), label: 'Look', chance: 74, danger: 'normal' },
    ]
    expect(applyCommand(state, TEST_WORLD, { type: 'choose', optionId: 'a' }).result.ok).toBe(true)
  })
})

describe('refused commands', () => {
  const act = (action: unknown): unknown => ({ type: 'intent', intent: action, confirmed: false })
  const rows: [string, () => GameState, unknown][] = [
    ['not a command', game, null],
    ['an unknown command', game, { type: 'cheat' }],
    ['an unknown choice', game, { type: 'choose', optionId: 'nope' }],
    ['no intent', game, act(undefined)],
    ['an unknown action', game, act({ action: 'fly', target: null, item: null })],
    ['a target that is not a name', game, act({ action: 'go', target: 7, item: null })],
    ['a bad manner', game, act(intent('talk', { target: 'keeper', manner: 'sing' as 'ask' }))],
    ['an unknown exit', game, act(intent('go', { target: 'moon' }))],
    ['a blocked exit', () => game('shed'), act(intent('go', { target: 'cave' }))],
    ['sneaking through a blocked exit', () => game('shed'), act(intent('sneak', { target: 'cave' }))],
    ['walking past enemies', () => game('cave'), act(intent('go', { target: 'quay' }))],
    ['resting among enemies', () => game('cave'), act(intent('rest'))],
    ['talking to someone elsewhere', game, act(intent('talk', { target: 'rival' }))],
    ['a target that is a built-in name', game, act(intent('talk', { target: 'constructor' }))],
    ['taking what is not here', game, act(intent('take', { target: 'tideGlass' }))],
    ['investigating what is not here', game, act(intent('investigate', { target: 'crab' }))],
    ['using an item not held', game, act(intent('use_item', { item: 'salve' }))],
    ['using a tool with no use', game, act(intent('use_item', { item: 'prybar' }))],
    ['a salve at full HP', () => game('quay', (s) => { s.player.items.push('salve') }), act(intent('use_item', { item: 'salve' }))],
    ['a tide glass on land', () => game('quay', hurt), act(intent('use_item', { item: 'tideGlass' }))],
    ['anything after the end', () => game('quay', (s) => { s.phase = 'ended' }), act(intent('rest'))],
  ]

  it.each(rows)('%s leaves the state alone', (_name, setup, command) => {
    const state = setup()
    const hash = stateHash(state)
    const applied = applyCommand(deepFreeze(state), TEST_WORLD, command)
    expect(applied.result.ok).toBe(false)
    expect(applied.state).toBe(state)
    expect(stateHash(applied.state)).toBe(hash)
  })

  it('accepts the gated exit once its flag is set', () => {
    const state = game('shed', (s) => { s.flags['key:turned'] = 1 })
    expect(run(state, intent('go', { target: 'cave' }), 'success').after.scene.locationId).toBe('cave')
  })
})
