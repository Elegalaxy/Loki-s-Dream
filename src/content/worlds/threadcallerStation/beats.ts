// The spine of Threadcaller Station (design section 12.3): six beats in order,
// the signal ranks and the three endings. A beat's flag opens the next way on.
// Every beat waits, so standing still never moves this story. Only the Supply
// Arm is ever closed: it holds no decision.

import type { BeatDef, EndingDef, RankDef } from '../../../sim/types.ts'

export const beats: BeatDef[] = [
  { id: 'theBerth', name: 'The empty berth', trigger: { locationId: 'emptyBerth', flag: null }, sets: ['ship:gone'], closesDoor: null, waits: true },
  { id: 'theRoll', name: 'Counted twice', trigger: { locationId: 'sleepPod', flag: 'ship:gone' }, sets: ['roll:doubled'], closesDoor: 'supplyArm', waits: true },
  { id: 'theReplies', name: 'Your own hand', trigger: { locationId: 'replyDesk', flag: 'roll:doubled' }, sets: ['replies:seen'], closesDoor: null, waits: true },
  { id: 'theSides', name: 'Two askers', trigger: { locationId: 'listeningPost', flag: 'replies:seen' }, sets: ['sides:open'], closesDoor: null, waits: true },
  { id: 'theAnswerer', name: 'The answerer', trigger: { locationId: 'answeringRoom', flag: 'sides:open' }, sets: ['ansel:found'], closesDoor: null, waits: true },
  { id: 'theLine', name: 'The line', trigger: { locationId: 'openLine', flag: 'ansel:found' }, sets: ['line:reached'], closesDoor: null, waits: true },
]

export const ranks: RankDef[] = [
  { name: 'Static', fromLevel: 1 },
  { name: 'Murmur', fromLevel: 3 },
  { name: 'Signal', fromLevel: 5 },
  { name: 'Relay', fromLevel: 7 },
  { name: 'Caller', fromLevel: 9 },
]

export const endings: Record<string, EndingDef> = {
  silent: { id: 'silent', name: 'Let the line go quiet' },
  open: { id: 'open', name: 'Left the line open' },
  across: { id: 'across', name: 'Went to answer' },
}
