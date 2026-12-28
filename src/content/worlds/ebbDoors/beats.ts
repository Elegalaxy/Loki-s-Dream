// The spine of The Ebb Doors (design section 12.1): six beats in order, the
// lantern ranks, the three endings, and the plain words for each. A beat's flag
// opens the next way down. A beat can fire wherever the player is (the turn
// budget), so its line must not say where they are. Only the Low Door is ever closed: what happens to the
// crewmate behind the Lantern Door must stay within reach.

import type { BeatDef, EndingDef, RankDef } from '../../../sim/types.ts'
import type { EndingPart, StoryText } from '../../types.ts'

export const beats: BeatDef[] = [
  { id: 'crewLost', name: 'The crew is lost', trigger: { locationId: 'lowWell', flag: null }, sets: ['crew:lost'], closesDoor: null, waits: true },
  { id: 'theDebt', name: 'The debt', trigger: { locationId: 'licensingHall', flag: 'crew:lost' }, sets: ['debt:owed'], closesDoor: 'lowDoor' },
  { id: 'cityDoor', name: 'A door opened from the city', trigger: { locationId: 'wrongHinge', flag: 'debt:owed' }, sets: ['door:forced'], closesDoor: null, waits: true },
  { id: 'theSides', name: 'Choosing a side', trigger: { locationId: 'steps', flag: 'door:forced' }, sets: ['sides:open'], closesDoor: null },
  { id: 'theLantern', name: 'The lantern below', trigger: { locationId: 'lampHollow', flag: 'sides:open' }, sets: ['lantern:found'], closesDoor: null, waits: true },
  { id: 'deepestDoor', name: 'The deepest door', trigger: { locationId: 'farSide', flag: 'lantern:found' }, sets: ['last:reached'], closesDoor: null },
]

export const ranks: RankDef[] = [
  { name: 'Unlit', fromLevel: 1 },
  { name: 'Tallow', fromLevel: 3 },
  { name: 'Brass', fromLevel: 5 },
  { name: 'Silver', fromLevel: 7 },
  { name: 'Storm', fromLevel: 9 },
]

export const endings: Record<string, EndingDef> = {
  closed: { id: 'closed', name: 'Closed from inside' },
  open: { id: 'open', name: 'Left open' },
  claimed: { id: 'claimed', name: 'Claimed' },
}

/** What beat 4 and beat 5 did, told differently by each ending. */
function aftermath(registrar: string, smuggler: string, neither: string, rescued: string, left: string, unmet: string): EndingPart[] {
  return [
    { cases: [{ flag: 'side:registrar', text: registrar }, { flag: 'side:smuggler', text: smuggler }], otherwise: neither },
    { cases: [{ flag: 'ness:rescued', text: rescued }, { flag: 'ness:left', text: left }], otherwise: unmet },
  ]
}

export const story: StoryText = {
  words: {
    tagline: 'Dive the doors on the seabed while the tide is out.',
    clock: 'Tide',
    clockLost: 'the water gains on you by {turns}',
    clockWon: 'you win back {turns} of tide',
    outOfClock: 'out of tide',
    pulledBack: 'your flame pulls you back to {place}',
    home: 'the city',
    background: 'gulls',
  },
  // The other doors open in the same turn that first names them, so they need no lock.
  locks: {
    lowSill: { name: 'the Low Door', knownWhen: 'closed:lowDoor', cases: [], otherwise: 'shut since your crew was lost' },
    wrongPorch: { name: 'the Wrongway Door', knownWhen: 'debt:owed', cases: [], otherwise: 'work off the debt first' },
  },
  // Names only what a first scene may hear of, since the narrator's check lets
  // recent history be named (design section 4.2).
  opening:
    'Carrow Quay lives on what divers bring up from the doors that stand on the seabed at low tide. ' +
    'You are one of them: newly licensed, with a lantern tied to a flame that should pull you back if you die. ' +
    'Ness Arrow and the rest of your crew have gone ahead through the Low Door. ' +
    'You are on the Steps, a tide behind. The way down is across the Flats.',
  beats: {
    crewLost: 'your crew is lost behind a door, and only you have come back',
    theDebt: 'the Licensing Office lays the loss on you, and the Toll Door is where you start working off the debt alone',
    cityDoor: 'you now know of a door that was opened from the city side',
    theSides: 'the registrar and the smuggler are both waiting to hear which of them you trust',
    theLantern: 'one of your crew still has a lantern burning below',
    deepestDoor: 'the deepest door is waiting, and what becomes of it is yours to settle',
  },
  decisions: {
    'debt:worked': 'the first of the debt is worked off in chests, and the office licenses you for the Wrongway Door',
    'side:registrar': 'you have thrown in with Odile Marsh',
    'side:smuggler': 'you have thrown in with Wick Sorrel',
    'ness:rescued': 'you bring Ness Arrow and her lantern up out of the dark',
    'ness:left': 'you leave Ness Arrow’s lantern burning behind you',
  },
  endings: {
    closed: {
      opening: 'You draw the deepest door shut from the inside, and every other door on the seabed swings closed after it.',
      parts: aftermath(
        'Odile Marsh writes your name into the register as lost in good standing and strikes out your debt.',
        'Wick Sorrel tells the Row what you did, and for once adds nothing to it.',
        'Up in Carrow Quay the office records a fault in the tides and asks no questions.',
        'Ness Arrow trims your flame at the Flame House each evening and will not let Pell take it down.',
        'Somewhere above the Lamp Hollow a single lantern burns on with nobody coming for it.',
        'No one is left who knows which lanterns were still burning when the water closed.',
      ),
    },
    open: {
      opening: 'You swim for the surface and leave the deepest door standing open behind you.',
      parts: aftermath(
        'Odile Marsh stamps your debt as paid and does not meet your eye while she does it.',
        'Wick Sorrel has salvage on the tables by morning and saves you a fair share.',
        'The Licensing Office goes on selling licences, and the queue is as long as ever.',
        'Ness Arrow sits with you in the Gull Loft and counts the new divers going out.',
        'At low tide you still look for one light under the water, and then make yourself stop.',
        'The city stays rich, and you never learn what else was left burning down there.',
      ),
    },
    claimed: {
      opening: 'You lay your hand on the frame of the deepest door, and it answers to you.',
      parts: aftermath(
        'Odile Marsh brings the register down to the steps and asks what terms you want.',
        'Wick Sorrel is first in line to deal, grinning rather less than usual.',
        'The office sends Bram Tolley to object, and he does not get past the first step.',
        'Ness Arrow holds your lantern while you decide who may dive, and she argues with every third choice.',
        'The one lantern you left below is yours to command now, and it has not forgiven you.',
        'Every flame in the Flame House leans toward you, including some that should be out.',
      ),
    },
  },
}
