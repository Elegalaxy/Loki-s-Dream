import { describe, expect, it } from 'vitest'
import { ebbDoors, worlds } from '../content/index.ts'
import { ACTION_KINDS, TIERS, type Fact, type Intent, type TurnResult } from '../sim/types.ts'
import { renderTurn } from './template.ts'

const { world, story } = ebbDoors

const render = (facts: Fact[], patch: Partial<TurnResult> = {}, flags: Record<string, number> = {}): string =>
  renderTurn(
    { world, story, flags },
    { turn: 1, intent: { action: 'rest', target: null, item: null }, tier: 'success', roll: 1, chance: 50, danger: 'normal', facts, ...patch },
  )

function sound(text: string): void {
  expect(text).not.toMatch(/undefined|null|NaN|[{}]| {2}| \.|\.\.|\bthe the\b/)
  expect(text).toMatch(/^[A-Z].*\.$/)
}

const sentences = (text: string): number => text.split(/\.(?:\s|$)/).filter(Boolean).length

/** One of every kind; the type makes a new kind fail to compile until it is added. */
const EVERY: { [K in Fact['kind']]: (Fact & { kind: K })[] } = {
  damage: [{ kind: 'damage', who: 'player', amount: 12 }, { kind: 'damage', who: 'siltCrab', amount: 3 }],
  heal: [{ kind: 'heal', amount: 25 }],
  itemGained: [{ kind: 'itemGained', item: 'stormGlass' }],
  itemLost: [{ kind: 'itemLost', item: 'rope' }],
  itemUsed: [{ kind: 'itemUsed', item: 'salve' }],
  moved: [{ kind: 'moved', to: 'flats' }],
  attitude: [{ kind: 'attitude', npc: 'odile', delta: 1 }, { kind: 'attitude', npc: 'bram', delta: -2 }],
  enemyHit: [{ kind: 'enemyHit', enemy: 'undertow', hits: 1 }, { kind: 'enemyHit', enemy: 'mirrorEel', hits: 2 }],
  enemyDown: [{ kind: 'enemyDown', enemy: 'bellWraith' }],
  enemyFled: [{ kind: 'enemyFled', enemy: 'doorLeech' }],
  status: [
    { kind: 'status', id: 'scarred', turns: 5 },
    { kind: 'status', id: 'scarred', turns: 0 },
    { kind: 'status', id: 'braced', turns: 1 },
    { kind: 'status', id: 'braced', turns: 0 },
  ],
  learned: Object.keys(world.clues).map((clue) => ({ kind: 'learned', clue })),
  tide: [{ kind: 'tide', amount: -1 }, { kind: 'tide', amount: 2 }],
  complication: [{ kind: 'complication', what: 'tide' }, { kind: 'complication', what: 'alarm' }, { kind: 'complication', what: 'attitude' }],
  beat: world.beats.map((beat) => ({ kind: 'beat', beat: beat.id })),
  decided: Object.keys(story.decisions).map((flag) => ({ kind: 'decided', flag })),
  xp: [{ kind: 'xp', amount: 60 }],
  levelUp: [{ kind: 'levelUp', level: 3 }],
  died: [{ kind: 'died' }],
  returned: [{ kind: 'returned', at: 'flameHouse' }],
  cheatedDeath: [{ kind: 'cheatedDeath', reward: 'drownedBell' }, { kind: 'cheatedDeath', reward: null }],
  impossible: [{ kind: 'impossible', reason: 'that is not here' }],
  ending: Object.keys(world.endings).map((id) => ({ kind: 'ending', id })),
}

describe('template narration', () => {
  it('renders every fact kind with nothing left empty', () => {
    for (const fact of Object.values(EVERY).flat()) sound(render([fact]))
  })

  it('renders every action at every tier, aimed or not', () => {
    const targets: Partial<Intent>[] = [{}, { target: 'siltCrab' }, { target: 'odile' }, { target: 'flats', item: 'salve' }]
    for (const action of ACTION_KINDS) {
      for (const tier of TIERS) {
        for (const patch of targets) {
          const text = render([], { tier, intent: { action, target: null, item: null, ...patch } })
          sound(text)
          expect(sentences(text)).toBe(1)
        }
      }
    }
  })

  it('keeps a crowded turn to three sentences', () => {
    const all = Object.values(EVERY).flat().filter((fact) => fact.kind !== 'ending')
    const text = render(all)
    sound(text)
    expect(sentences(text)).toBe(3)
  })

  it('does not say the same thing twice', () => {
    const text = render(
      [{ kind: 'moved', to: 'flats' }, { kind: 'xp', amount: 5 }, { kind: 'xp', amount: 60 }],
      { intent: { action: 'go', target: 'flats', item: null } },
    )
    expect(text).toBe('You head for the Flats, and nothing troubles you. You gain 65 experience.')
  })

  it('says only why, when the action is impossible', () => {
    expect(render(EVERY.impossible, { tier: null })).toBe('That cannot be done, because that is not here.')
  })

  it('tells each ending by what was decided, with a default when nothing was', () => {
    const flagSets: Record<string, number>[] = [
      {},
      { 'side:registrar': 1 },
      { 'side:smuggler': 1, 'ness:rescued': 1 },
      { 'side:registrar': 1, 'ness:left': 1 },
    ]
    const told = new Set<string>()
    for (const fact of EVERY.ending) {
      for (const flags of flagSets) {
        const text = render([{ kind: 'xp', amount: 5 }, fact], {}, flags)
        sound(text)
        expect(sentences(text)).toBe(3)
        told.add(text)
      }
    }
    expect(told.size).toBe(EVERY.ending.length * flagSets.length)
  })

  it('tells the clock and the return in the words of the world', () => {
    const words = {
      ...story.words,
      clockLost: 'the air costs you {turns}',
      clockWon: 'you save {turns}',
      pulledBack: 'you are dragged to {place}',
      home: 'home',
    }
    const text = renderTurn(
      { world, story: { ...story, words }, flags: {} },
      {
        turn: 1,
        intent: { action: 'rest', target: null, item: null },
        tier: null,
        roll: 1,
        chance: null,
        danger: 'normal',
        facts: [{ kind: 'tide', amount: -1 }, { kind: 'tide', amount: 2 }, { kind: 'returned', at: 'nowhere' }],
      },
    )
    expect(text).toBe('The air costs you 1 turn; you save 2 turns. You are dragged to home.')
  })

  it('gives no article to an item named after a person', () => {
    const spire = worlds.find((w) => w.world.id === 'emberedSpire')!
    const gained = (item: string): string => renderTurn(
      { ...spire, flags: {} },
      { turn: 1, intent: { action: 'rest', target: null, item: null }, tier: null, roll: null, chance: null, danger: 'normal', facts: [{ kind: 'itemGained', item }] },
    )
    expect(gained('ilvensHook')).toContain("Ilven's hook")
    expect(gained('ilvensHook')).not.toContain("the Ilven's")
    expect(gained('climbersKnife')).toContain("the climber's knife")
  })

  it('never shows an id it does not know', () => {
    const text = render([{ kind: 'itemGained', item: 'mysteryThing' }, { kind: 'beat', beat: 'noSuchBeat' }])
    sound(text)
    expect(text).not.toMatch(/mysteryThing|noSuchBeat/)
  })
})
