import { describe, expect, it } from 'vitest'
import { ebbDoors, emberedSpire, threadcallerStation, type WorldContent } from '../content/index.ts'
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
    expect(reason('listeningPost', 'officeStair')).toBe('the Office wants your word first')
    expect(reason('listeningPost', 'officeStair', 'side:habitats')).toBe('your word is with the Free Habitats')
    expect(reason('listeningPost', 'officeStair', 'side:office')).toBeUndefined()
    expect(reason('salvageCamp', 'outerHull')).toBe('the Free Habitats want your word first')
    expect(reason('salvageCamp', 'outerHull', 'side:office')).toBe('your word is with the Office')
    expect(reason('salvageCamp', 'outerHull', 'side:habitats')).toBeUndefined()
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
