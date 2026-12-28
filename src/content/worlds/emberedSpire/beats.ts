// The spine of The Embered Spire (design section 12.2): six beats in order, the
// ember ranks and the three endings. A beat's flag opens the next way up. A beat
// can fire wherever the player is (the turn budget), so its line must not say
// where they are. Only the Cracked Shaft is ever closed: it holds no decision.

import type { BeatDef, EndingDef, RankDef } from '../../../sim/types.ts'

export const beats: BeatDef[] = [
  { id: 'theFall', name: 'The fall', trigger: { locationId: 'shaftFoot', flag: null }, sets: ['fall:survived'], closesDoor: null, waits: true },
  { id: 'theClaim', name: 'The claim', trigger: { locationId: 'brassworks', flag: 'fall:survived' }, sets: ['mark:claimed'], closesDoor: 'crackedShaft' },
  { id: 'theHands', name: 'Cut by hand', trigger: { locationId: 'freshCut', flag: 'mark:claimed' }, sets: ['fissure:seen'], closesDoor: null, waits: true },
  { id: 'theTrial', name: 'The trial', trigger: { locationId: 'hangingCathedral', flag: 'fissure:seen' }, sets: ['trial:open'], closesDoor: null },
  { id: 'theBrother', name: 'The brother', trigger: { locationId: 'engineLoft', flag: 'trial:open' }, sets: ['ilven:found'], closesDoor: null, waits: true },
  { id: 'theSleeper', name: 'The sleeper', trigger: { locationId: 'sleepersEye', flag: 'ilven:found' }, sets: ['eye:reached'], closesDoor: null },
]

export const ranks: RankDef[] = [
  { name: 'Ash', fromLevel: 1 },
  { name: 'Spark', fromLevel: 3 },
  { name: 'Coal', fromLevel: 5 },
  { name: 'Brand', fromLevel: 7 },
  { name: 'Beacon', fromLevel: 9 },
]

export const endings: Record<string, EndingDef> = {
  asleep: { id: 'asleep', name: 'Sung to sleep' },
  awake: { id: 'awake', name: 'Let it wake' },
  dreamer: { id: 'dreamer', name: 'Taken up the dream' },
}
