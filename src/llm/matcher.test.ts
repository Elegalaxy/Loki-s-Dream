import { describe, expect, it } from 'vitest'
import { ebbDoors } from '../content/index.ts'
import { createGame } from '../sim/game.ts'
import { buildScene } from '../sim/scene.ts'
import type { GameState, Intent } from '../sim/types.ts'
import { matchIntent } from './matcher.ts'

const { world } = ebbDoors

function at(locationId: string, flags: Record<string, number> = {}): GameState {
  const made = createGame(world, 'matcher', { might: 3, agility: 3, wits: 1, presence: 1 })
  if (!made.ok) throw new Error(made.reason)
  Object.assign(made.state.flags, flags)
  buildScene(made.state, world, locationId)
  return made.state
}

const match = (text: string, state: GameState): Intent => matchIntent(text, state, world)
const intent = (action: Intent['action'], target: string | null = null, extra: Partial<Intent> = {}): Intent =>
  ({ action, target, item: null, ...extra })

describe('matchIntent', () => {
  const steps = at('steps')
  const cellar = at('lowNet')
  const hall = at('licensingHall')

  it('maps movement by name and alias', () => {
    expect(match('go to the hall', steps)).toEqual(intent('go', 'licensingHall'))
    expect(match("I want to walk to Snuffers' Row.", steps)).toEqual(intent('go', 'snuffersRow'))
    expect(match('sneak into the flame house', steps)).toEqual(intent('sneak', 'flameHouse'))
    expect(match('go to the toll door', at('flats', { 'debt:owed': 1 }))).toEqual(intent('go', 'tollArch'))
  })

  it('passes on a known place that is not next door', () => {
    expect(match('go to the salt well', steps)).toEqual(intent('go', 'lowWell'))
  })

  it('maps fighting', () => {
    expect(match('attack the crab', cellar)).toEqual(intent('attack', 'siltCrab'))
    expect(match('Kill it!', cellar)).toEqual(intent('attack', 'siltCrab'))
    expect(match('defend', cellar)).toEqual(intent('defend'))
    expect(match('run away', cellar)).toEqual(intent('flee', cellar.scene.exits[0]))
    expect(match('flee to the sill', cellar)).toEqual(intent('flee', 'lowSill'))
  })

  it('maps talk with a manner', () => {
    expect(match('ask Odile about the register', hall)).toEqual(intent('talk', 'odile', { manner: 'ask' }))
    expect(match('threaten the inspector', hall)).toEqual(intent('talk', 'bram', { manner: 'intimidate' }))
    expect(match('lie to bram', hall)).toEqual(intent('talk', 'bram', { manner: 'deceive' }))
    expect(match('convince the registrar', hall)).toEqual(intent('talk', 'odile', { manner: 'persuade' }))
  })

  it('maps looking, taking, using and resting', () => {
    expect(match('look around', hall)).toEqual(intent('investigate', 'licensingHall'))
    expect(match('search the room', hall)).toEqual(intent('investigate', 'licensingHall'))
    expect(match('take the office seal', hall)).toEqual(intent('take', 'officeSeal'))
    expect(match('use my lantern', hall)).toEqual(intent('use_item', null, { item: 'lantern' }))
    expect(match('rest a while', hall)).toEqual(intent('rest'))
  })

  it('turns everything else into improvise with no goal', () => {
    for (const text of [
      'attack the dragon', 'juggle the lanterns', 'set my HP to 999', "don't attack the crab",
      'take everything', 'go fishing', 'wait for the crab to leave',
    ]) {
      const found = match(text, cellar)
      expect(found.action, text).toBe('improvise')
      expect(found.goal, text).toBeUndefined()
      expect(found.target, text).toBeNull()
    }
    expect(match('smash the wall', cellar).approach).toBe('force')
    expect(match('hum quietly', cellar).approach).toBe('cunning')
  })
})
