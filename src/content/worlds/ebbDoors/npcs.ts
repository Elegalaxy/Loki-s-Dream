// The people of The Ebb Doors (plan section 2.6), with the attitude each starts
// at and the clue each gives up when talked round.

import type { NpcDef } from '../../../sim/types.ts'

const npc = (id: string, name: string, aliases: string[], attitude: number, clue: string | null): [string, NpcDef] =>
  [id, { id, name, aliases, attitude, clue }]

export const npcs: Record<string, NpcDef> = Object.fromEntries([
  npc('odile', 'Odile Marsh', ['odile', 'registrar', 'marsh'], 0, 'missingPages'),
  npc('bram', 'Bram Tolley', ['bram', 'inspector', 'tolley'], -2, 'bramsLedger'),
  npc('wick', 'Wick Sorrel', ['wick', 'smuggler', 'sorrel'], 0, 'wickTrade'),
  npc('pell', 'Pell', ['keeper', 'keeper of flames'], 1, 'coldHooks'),
  npc('hask', 'Hask', ['rival', 'rival diver'], -1, 'doorOrder'),
  npc('ness', 'Ness Arrow', ['ness', 'arrow', 'crewmate'], 2, 'crewNotes'),
])
