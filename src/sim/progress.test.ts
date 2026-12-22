import { describe, expect, it } from 'vitest'
import { applyCommand } from './commands.ts'
import { TEST_WORLD } from './fixtures.ts'
import { awardXp, checkXp, rankFor } from './progress.ts'
import { act, gameAt, intent } from './testing.ts'

describe('experience', () => {
  it('pays more for riskier checks and nothing for failure or what cannot fail', () => {
    expect(['normal', 'risky', 'lethal', 'catastrophic'].map((d) => checkXp('attack', 'success', d as 'normal')))
      .toEqual([5, 12, 30, 30])
    expect(checkXp('talk', 'partial', 'normal')).toBe(5)
    expect(checkXp('talk', 'failure', 'normal')).toBe(0)
    expect(checkXp('rest', 'success', 'normal')).toBe(0)
    expect(checkXp('go', 'critSuccess', 'normal')).toBe(0)
    expect(checkXp(null, 'success', 'normal')).toBe(0)
  })

  it('is awarded by a successful turn', () => {
    expect(act(gameAt('quay'), intent('investigate'), 'success').state.player.xp).toBe(5)
    expect(act(gameAt('quay'), intent('investigate'), 'failure').state.player.xp).toBe(0)
  })

  it('pays once per target for what can be repeated for ever', () => {
    const talk = intent('talk', { target: 'keeper', manner: 'ask' })
    const first = act(gameAt('quay'), talk, 'success').state
    expect(first.player.xp).toBe(5)
    expect(act(first, talk, 'success').state.player.xp).toBe(5)
  })

  it('gives stat points at even levels, skills at odd ones from 3, and stops at 10', () => {
    const state = gameAt('quay')
    const facts = awardXp(state, 450)
    expect(facts.flatMap((f) => (f.kind === 'levelUp' ? [f.level] : []))).toEqual([2, 3, 4, 5])
    expect(state.player).toMatchObject({ level: 5, points: 2, skillPicks: 2 })
    awardXp(state, 10_000)
    expect(state.player).toMatchObject({ level: 10, points: 5, skillPicks: 4 })
  })

  it('names the rank for a level', () => {
    expect([1, 2, 3, 5, 10].map((level) => rankFor(TEST_WORLD, level))).toEqual(['Unlit', 'Unlit', 'Tallow', 'Brass', 'Brass'])
  })
})

describe('taking a level reward', () => {
  const ready = () => gameAt('quay', (s) => {
    s.player.points = 1
    s.player.skillPicks = 1
    s.player.stats.wits = 5
  })

  it('raises a stat or learns a skill without passing a turn', () => {
    const spent = applyCommand(ready(), TEST_WORLD, { type: 'spendPoint', stat: 'might' })
    expect(spent.result).toEqual({ ok: true, turn: null })
    expect(spent.state.player).toMatchObject({ points: 0, stats: { might: 3 } })
    const learned = applyCommand(spent.state, TEST_WORLD, { type: 'learnSkill', skill: 'keenEye' })
    expect(learned.state.player).toMatchObject({ skillPicks: 0, skills: ['keenEye'] })
    expect(learned.state.turn).toBe(0)
  })

  it.each([
    ['a full stat', { type: 'spendPoint', stat: 'wits' }],
    ['an unknown stat', { type: 'spendPoint', stat: 'luck' }],
    ['an unknown skill', { type: 'learnSkill', skill: 'constructor' }],
    ['no skill', { type: 'learnSkill' }],
  ])('refuses %s', (_name, command) => {
    const state = ready()
    const applied = applyCommand(state, TEST_WORLD, command)
    expect(applied.result.ok).toBe(false)
    expect(applied.state).toBe(state)
  })

  it('refuses a spend with nothing earned and a skill already known', () => {
    expect(applyCommand(gameAt('quay'), TEST_WORLD, { type: 'spendPoint', stat: 'might' }).result.ok).toBe(false)
    expect(applyCommand(gameAt('quay'), TEST_WORLD, { type: 'learnSkill', skill: 'keenEye' }).result.ok).toBe(false)
    const known = ready()
    known.player.skills = ['keenEye']
    expect(applyCommand(known, TEST_WORLD, { type: 'learnSkill', skill: 'keenEye' }).result.ok).toBe(false)
  })
})
