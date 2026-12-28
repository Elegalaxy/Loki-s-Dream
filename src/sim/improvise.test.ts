import { describe, expect, it } from 'vitest'
import { chanceFor } from './checks.ts'
import { applyCommand } from './commands.ts'
import { TEST_WORLD } from './fixtures.ts'
import { itemsAt } from './place.ts'
import { stateHash } from './hash.ts'
import { raiseDanger } from './improvise.ts'
import { createRng, nextInt } from './rng.ts'
import { act, factKinds, gameAt, intent } from './testing.ts'
import {
  ACTION_KINDS,
  APPROACHES,
  GOALS,
  TIERS,
  type GameState,
  type Goal,
  type Intent,
} from './types.ts'

const improvise = (goal: Goal | undefined, patch: Partial<Intent> = {}): Intent =>
  intent('improvise', { approach: 'cunning', goal, ...patch })

const weak = (at: string, patch: (state: GameState) => void = () => {}): GameState =>
  gameAt(at, (state) => {
    state.player.stats = { might: 1, agility: 1, wits: 1, presence: 1 }
    patch(state)
  })

const send = (state: GameState, action: Intent, confirmed = true) =>
  applyCommand(state, TEST_WORLD, { type: 'intent', intent: action, confirmed })

/** Each goal, a scene that allows it, one that does not, and what success shows. */
const GOAL_CASES: [Goal, () => GameState, () => GameState, string][] = [
  ['harm', () => weak('cave'), () => weak('quay'), 'enemyHit'],
  ['evade', () => weak('cave'), () => weak('quay'), 'moved'],
  ['pass', () => weak('cave'), () => weak('quay', (s) => { s.flags['closed:lowDoor'] = 1 }), 'moved'],
  ['learn', () => weak('quay'), () => weak('shed'), 'learned'],
  ['sway', () => weak('quay'), () => weak('cave'), 'attitude'],
  ['obtain', () => weak('quay'), () => weak('cave'), 'itemGained'],
  ['protect', () => weak('cave'), () => weak('quay'), 'status'],
]

describe('improvising past enemies', () => {
  const past = improvise('pass', { target: 'quay' })

  it('carries the risk of a sneak', () => {
    const hurt = (tier: 'partial' | 'failure'): boolean =>
      act(weak('cave'), past, tier).facts.some((fact) => fact.kind === 'damage')
    expect(hurt('failure')).toBe(true)
    expect(hurt('partial')).toBe(false)
  })

  it('asks first when that strike could kill', () => {
    const { result } = send(weak('cave', (s) => { s.player.hp = 25 }), past, false)
    expect(result).toMatchObject({ ok: false, needsConfirm: { danger: 'catastrophic' } })
  })
})

describe.each(GOAL_CASES)('improvising to %s', (goal, allowed, denied, effect) => {
  // 'pass' needs a scene with no open way at all, so it names one that is shut.
  const patch = goal === 'pass' ? { target: 'cave' } : {}

  it('works when the scene allows it', () => {
    const state = allowed()
    const { facts, turn } = act(state, improvise(goal), 'success')
    expect(factKinds(facts)).toContain(effect)
    expect(turn.intent.action).toBe('improvise')
  })

  it('is impossible, free and unrolled when it does not', () => {
    const state = denied()
    const hash = stateHash(state)
    const { state: after, result } = send(state, improvise(goal, patch))
    if (!result.ok || !result.turn) throw new Error('refused')
    expect(factKinds(result.turn.facts)).toEqual(['impossible'])
    expect(result.turn).toMatchObject({ turn: 0, tier: null, roll: null, chance: null })
    expect(after).toBe(state)
    expect(stateHash(after)).toBe(hash)
  })
})

describe('impossible actions', () => {
  it.each([
    ['a target that is not here', weak('quay'), improvise('sway', { target: 'rival' })],
    ['an item not held', weak('quay'), improvise('learn', { item: 'salve' })],
    ['an ability the player lacks', weak('quay'), improvise('pass', { needs: ['flight'] })],
    ['a plain action needing a lacked ability', weak('quay'), intent('go', { target: 'shed', needs: ['flight'] })],
  ])('covers %s', (_name, state, action) => {
    const { state: after, result } = send(state, action)
    if (!result.ok || !result.turn) throw new Error('refused')
    expect(factKinds(result.turn.facts)).toEqual(['impossible'])
    expect(after).toBe(state)
  })

  it('allows an ability the player has as an item or a skill', () => {
    const { facts } = act(weak('quay'), intent('go', { target: 'shed', needs: ['prybar'] }), 'success')
    expect(factKinds(facts)).toEqual(['moved'])
  })
})

describe('the improvise check', () => {
  it('takes its stat from the approach and is one step harder than the normal action', () => {
    const state = gameAt('quay')
    // Wits 3 gives 74 on a normal check; taking is easy, so improvised it is normal.
    expect(chanceFor(state, TEST_WORLD, improvise('learn'))).toBe(59)
    expect(chanceFor(state, TEST_WORLD, improvise('obtain'))).toBe(74)
    expect(chanceFor(state, TEST_WORLD, improvise('obtain', { approach: 'social' }))).toBe(58)
  })

  it('shows a danger label one tier above the odds', () => {
    expect(['normal', 'risky', 'lethal', 'catastrophic'].map((d) => raiseDanger(d as 'normal')))
      .toEqual(['risky', 'lethal', 'catastrophic', 'catastrophic'])
    expect(act(weak('quay'), improvise('learn'), 'success').turn.danger).toBe('risky')
  })

  it('pays no survival reward for the raised label alone', () => {
    const state = weak('cave', (s) => { s.player.hp = 100 })
    const { turn, facts } = act(state, improvise('harm', { target: 'wraith' }), 'success')
    expect(turn.danger).toBe('lethal')
    expect(factKinds(facts)).not.toContain('cheatedDeath')
  })

  it('adds one complication on failure, and only on failure', () => {
    for (const tier of TIERS) {
      const failed = tier === 'failure' || tier === 'critFailure'
      const { facts } = act(weak('quay'), improvise(undefined), tier)
      expect(facts.filter((fact) => fact.kind === 'complication')).toHaveLength(failed ? 1 : 0)
      if (!failed) expect(facts).toEqual([])
    }
  })

  it('can pick the tide, the alarm or an attitude, and only those that apply', () => {
    const seen = (state: () => GameState): Set<string> => {
      const kinds = new Set<string>()
      for (let salt = 0; salt < 60; salt += 1) {
        const start = state()
        start.rng.scene.a = salt
        for (const fact of act(start, improvise(undefined), 'failure').facts) {
          if (fact.kind === 'complication') kinds.add(fact.what)
        }
      }
      return kinds
    }
    expect(seen(() => weak('quay'))).toEqual(new Set(['alarm', 'attitude']))
    expect(seen(() => weak('cave', (s) => { s.dive = { doorId: 'lowDoor', tide: 9, overdue: 0 } })))
      .toEqual(new Set(['tide', 'alarm']))
    // A failed search already raises the alarm, which leaves only the attitude.
    const search = weak('quay', (s) => { s.flags['down:cave:crab'] = 1 })
    expect(act(search, improvise('learn'), 'failure').facts.flatMap((f) => (f.kind === 'complication' ? [f.what] : [])))
      .toEqual(['alarm', 'attitude'])
  })
})

describe('confirming lethal free text', () => {
  const doomed = (): GameState => weak('cave', (s) => { s.player.hp = 10 })

  it('asks first, drawing nothing and changing nothing', () => {
    const state = doomed()
    const hash = stateHash(state)
    const { state: after, result } = send(state, improvise('harm', { target: 'wraith' }), false)
    expect(result).toMatchObject({ ok: false, needsConfirm: { danger: 'catastrophic' } })
    expect(after).toBe(state)
    expect(stateHash(after)).toBe(hash)
    expect(send(state, improvise('harm', { target: 'wraith' }), true).result.ok).toBe(true)
  })

  it('asks for a plain action typed as text, but not for an offered choice', () => {
    const state = doomed()
    const attack = intent('attack', { target: 'wraith' })
    expect(send(state, attack, false).result.ok).toBe(false)
    state.scene.options = [{ id: 'x', archetype: 'aggressive', intent: attack, label: 'Attack', chance: 1, danger: 'catastrophic' }]
    expect(applyCommand(state, TEST_WORLD, { type: 'choose', optionId: 'x' }).result.ok).toBe(true)
  })
})

describe('random improvising', () => {
  it('never yields an item that was not in the scene, over 2,000 intents', () => {
    const rng = createRng('property').scene
    const pick = <T>(list: readonly T[]): T => list[nextInt(rng, 0, list.length - 1)]
    const names = [null, null, 'quay', 'shed', 'cave', 'keeper', 'rival', 'crab', 'wraith', 'salve', 'tideGlass', 'prybar', 'moon']
    const rewards = [...TEST_WORLD.survivalRewards.modest, ...TEST_WORLD.survivalRewards.mythic]
    let state = gameAt('quay')
    let gained = 0

    for (let i = 0; i < 2000; i += 1) {
      const action: Intent = {
        action: nextInt(rng, 0, 3) === 0 ? pick(ACTION_KINDS) : 'improvise',
        target: pick(names),
        item: nextInt(rng, 0, 3) === 0 ? pick(names) : null,
        approach: pick(APPROACHES),
        goal: nextInt(rng, 0, 7) === 0 ? undefined : pick(GOALS),
      }
      const present = itemsAt(state, TEST_WORLD, state.scene.locationId)
      const { state: after, result } = send(state, action)
      if (result.ok && result.turn && action.action === 'improvise') {
        const reward = result.turn.facts.flatMap((f) => (f.kind === 'cheatedDeath' && f.reward ? [f.reward] : []))
        for (const item of reward) expect(rewards).toContain(item)
        for (const fact of result.turn.facts) {
          if (fact.kind !== 'itemGained') continue
          gained += 1
          expect([...present, ...reward]).toContain(fact.item)
        }
      }
      // Start over now and then, so the walk keeps seeing fresh scenes.
      state = i % 100 === 99 ? gameAt(pick(['quay', 'shed', 'cave'])) : after
    }
    expect(gained).toBeGreaterThan(0)
  })
})
