// The people of The Embered Spire, with the attitude each starts at and the clue
// each gives up when talked round.

import type { NpcDef } from '../../../sim/types.ts'

const npc = (id: string, name: string, aliases: string[], attitude: number, clue: string | null): [string, NpcDef] =>
  [id, { id, name, aliases, attitude, clue }]

export const npcs: Record<string, NpcDef> = Object.fromEntries([
  npc('orsa', 'Orsa Kell', ['orsa', 'kell', 'high cantor', 'cantor'], 0, 'markedRoll'),
  npc('dagny', 'Dagny Orr', ['dagny', 'orr', 'forewoman'], 0, 'liftOrders'),
  npc('fennick', 'Fennick Moll', ['fennick', 'moll', 'smuggler'], 0, 'climbersWord'),
  npc('quill', 'Quill', ['shrine keeper', 'keeper'], 1, 'shrineCount'),
  npc('lasker', 'Hob Lasker', ['hob', 'lasker', 'ash sower', 'sower'], -1, 'unsownNames'),
  npc('ilven', 'Ilven Rask', ['ilven', 'rask', 'brother'], 2, 'ilvenPlan'),
])
