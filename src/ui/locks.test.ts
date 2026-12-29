import { describe, expect, it } from 'vitest'
import { ebbDoors, emberedSpire, hushAtWellpoint, threadcallerStation, type WorldContent } from '../content/index.ts'
import { matchIntent } from '../llm/matcher.ts'
import { createGame } from '../sim/game.ts'
import { openExits } from '../sim/place.ts'
import { buildScene } from '../sim/scene.ts'
import type { GameState, Intent } from '../sim/types.ts'
import { lockedWays } from './locks.ts'
import { runCommand } from './turnRunner.ts'

function at(content: WorldContent, locationId: string, ...flags: string[]): GameState {
  const made = createGame(content.world, 'locks', { might: 3, agility: 3, wits: 1, presence: 1 })
  if (!made.ok) throw new Error(made.reason)
  for (const flag of flags) made.state.flags[flag] = 1
  buildScene(made.state, content.world, locationId)
  return made.state
}

const names = (content: WorldContent, state: GameState): string[] => lockedWays(content, state).map((way) => way.name)

function refusal(content: WorldContent, state: GameState, intent: Intent): string {
  const outcome = runCommand(content, { state, transcript: [] }, { type: 'intent', intent, confirmed: true })
  if (outcome.kind !== 'refused') throw new Error(outcome.kind)
  return outcome.reason
}

describe('locked ways', () => {
  it('shows nothing the player has not heard of', () => {
    expect(lockedWays(ebbDoors, at(ebbDoors, 'flats'))).toEqual([])
    expect(lockedWays(emberedSpire, at(emberedSpire, 'brassworks'))).toEqual([])
    expect(lockedWays(emberedSpire, at(emberedSpire, 'hangingCathedral'))).toEqual([])
  })

  it('says why a known way is shut, and stops once it opens', () => {
    const owing = at(ebbDoors, 'flats', 'crew:lost', 'debt:owed', 'closed:lowDoor')
    expect(lockedWays(ebbDoors, owing)).toEqual([
      { to: 'lowSill', name: 'the Low Door', reason: 'shut since your crew was lost' },
      { to: 'wrongPorch', name: 'the Wrongway Door', reason: 'work off the debt first' },
    ])
    expect(names(ebbDoors, at(ebbDoors, 'flats', 'debt:owed', 'debt:worked'))).toEqual([])
  })

  it('tells the side not taken apart from no side yet, and hides a way either flag opens', () => {
    const reason = (...flags: string[]): string | undefined =>
      lockedWays(emberedSpire, at(emberedSpire, 'hangingCathedral', 'trial:open', ...flags))
        .find((way) => way.to === 'councilSteps')?.reason
    expect(reason()).toBe('the Council wants your word first')
    expect(reason('side:climb')).toBe('your word is with the Long Climb')
    expect(reason('side:council')).toBeUndefined()

    const summit = (...flags: string[]) =>
      names(emberedSpire, at(emberedSpire, 'hangingCathedral', 'ilven:found', ...flags))
    expect(summit()).toContain('the way to the summit')
    expect(summit('ilven:climbing')).not.toContain('the way to the summit')
  })

  it('gives the Station’s reasons for its inner doors and both ways up the Mast', () => {
    expect(lockedWays(threadcallerStation, at(threadcallerStation, 'junction'))).toEqual([])
    expect(lockedWays(threadcallerStation, at(threadcallerStation, 'listeningPost'))).toEqual([])
    expect(lockedWays(threadcallerStation, at(threadcallerStation, 'junction', 'roll:doubled'))).toEqual([
      { to: 'listeningPost', name: 'the inner doors', reason: 'strike your old name off the Muster Board first' },
    ])
    expect(names(threadcallerStation, at(threadcallerStation, 'junction', 'roll:doubled', 'name:struck'))).toEqual([])

    const reason = (place: string, to: string, ...flags: string[]): string | undefined =>
      lockedWays(threadcallerStation, at(threadcallerStation, place, 'sides:open', ...flags)).find((way) => way.to === to)?.reason
    expect(reason('listeningPost', 'officeStair')).toBe('the Office wants your word first, given to Sabel Quist at the Listening Post')
    expect(reason('listeningPost', 'officeStair', 'side:habitats')).toBe('your word is with the Free Habitats, so go over the hull from the Salvage Camp')
    expect(reason('listeningPost', 'officeStair', 'side:office')).toBeUndefined()
    expect(reason('salvageCamp', 'outerHull')).toBe('the Free Habitats want your word first, given to Kit Osei at the Salvage Camp')
    expect(reason('salvageCamp', 'outerHull', 'side:office')).toBe('your word is with the Office, so take the Office’s way up from the Listening Post')
    expect(reason('salvageCamp', 'outerHull', 'side:habitats')).toBeUndefined()
  })

  it('gives Wellpoint’s reasons for Greypool, both ways into the Vaults and the stair', () => {
    expect(lockedWays(hushAtWellpoint, at(hushAtWellpoint, 'square'))).toEqual([])
    expect(lockedWays(hushAtWellpoint, at(hushAtWellpoint, 'oldJetty'))).toEqual([])
    const reason = (place: string, to: string, ...flags: string[]): string | undefined =>
      lockedWays(hushAtWellpoint, at(hushAtWellpoint, place, ...flags)).find((way) => way.to === to)?.reason
    expect(reason('square', 'ironRungs', 'share:owed')).toBe(
      'chained until you carry the Council’s basket from the Brine Cellar of the Salting House, up the Cliff Road',
    )
    expect(reason('square', 'ironRungs', 'share:owed', 'basket:carried')).toBeUndefined()
    expect(reason('oldJetty', 'ironGrate', 'closed:shoreDrain')).toBe(
      'the tide has filled it to the roof, so your way now is up into the town',
    )
    expect(reason('square', 'pumpShaft', 'sides:open')).toBe('Obed Crole holds the key and wants your word at the Post Office first')
    expect(reason('square', 'pumpShaft', 'sides:open', 'side:brethren')).toBe(
      'your word is with the Brethren, so go down by the crypt under the chapel',
    )
    expect(reason('square', 'pumpShaft', 'sides:open', 'side:council')).toBeUndefined()
    expect(reason('chapel', 'cryptStair', 'sides:open')).toBe('Amery Stott holds the key and wants your word at the chapel first')
    expect(reason('chapel', 'cryptStair', 'sides:open', 'side:council')).toBe(
      'your word is with the Council, so go down by the pump house in Well Square',
    )
    expect(reason('chapel', 'cryptStair', 'sides:open', 'side:brethren')).toBeUndefined()
    expect(reason('oldJetty', 'thirdStep', 'nan:found')).toBe('first settle the matter of your slip with Nan Ockley in the Tally Room')
    expect(reason('oldJetty', 'thirdStep', 'nan:found', 'slip:yours')).toBeUndefined()
  })

  it('answers typed words for a shut way with its reason, at no cost', () => {
    const state = at(ebbDoors, 'flats', 'debt:owed')
    const reason = 'the Wrongway Door is locked (work off the debt first)'
    for (const words of ['go to the wrongway door', 'go to the porch']) {
      expect(refusal(ebbDoors, state, matchIntent(words, state, ebbDoors.world)), words).toBe(reason)
    }
    // A model that reads the door's name hands over the door's id.
    expect(refusal(ebbDoors, state, { action: 'go', target: 'wrongwayDoor', item: null })).toBe(reason)
    expect(openExits(state, ebbDoors.world, 'flats')).not.toContain('wrongPorch')
  })

  it('keeps the engine’s own reason for a way not yet heard of', () => {
    const state = at(ebbDoors, 'flats')
    expect(refusal(ebbDoors, state, { action: 'go', target: 'wrongPorch', item: null })).toBe('there is no open way there')
  })
})
