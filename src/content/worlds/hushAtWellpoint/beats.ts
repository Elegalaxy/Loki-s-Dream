// The spine of The Hush at Wellpoint (design section 12.4): six beats in order,
// the town's ranks and the three endings. A beat's flag opens the next way on.
// Beats 1, 3 and 5 wait for the player to go there; beats 2, 4 and 6 also come
// by themselves, as in the first two worlds. Only the Shore Drain is ever
// closed: it holds no decision.

import type { BeatDef, EndingDef, RankDef } from '../../../sim/types.ts'

export const beats: BeatDef[] = [
  { id: 'theName', name: 'Your name', trigger: { locationId: 'blackCistern', flag: null }, sets: ['name:heard'], closesDoor: null, waits: true },
  { id: 'theWelcome', name: 'Made welcome', trigger: { locationId: 'inn', flag: 'name:heard' }, sets: ['share:owed'], closesDoor: 'shoreDrain' },
  { id: 'theSlips', name: 'What the wells are fed', trigger: { locationId: 'offeringFloor', flag: 'share:owed' }, sets: ['feed:seen'], closesDoor: null, waits: true },
  { id: 'theSides', name: 'Two askers', trigger: { locationId: 'square', flag: 'feed:seen' }, sets: ['sides:open'], closesDoor: null },
  { id: 'theHand', name: 'The hand that wrote', trigger: { locationId: 'tallyRoom', flag: 'sides:open' }, sets: ['nan:found'], closesDoor: null, waits: true },
  { id: 'theEar', name: 'The listener', trigger: { locationId: 'deepEar', flag: 'nan:found' }, sets: ['ear:reached'], closesDoor: null },
]

export const ranks: RankDef[] = [
  { name: 'Stranger', fromLevel: 1 },
  { name: 'Lodger', fromLevel: 3 },
  { name: 'Neighbour', fromLevel: 5 },
  { name: 'Kin', fromLevel: 7 },
  { name: 'Elder', fromLevel: 9 },
]

export const endings: Record<string, EndingDef> = {
  mute: { id: 'mute', name: 'Gave it nothing' },
  kept: { id: 'kept', name: 'Stayed in Wellpoint' },
  told: { id: 'told', name: 'Told it everything' },
}
