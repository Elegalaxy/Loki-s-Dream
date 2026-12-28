// The people of Threadcaller Station, with the attitude each starts at and the
// clue each gives up when talked round.

import type { NpcDef } from '../../../sim/types.ts'

const npc = (id: string, name: string, aliases: string[], attitude: number, clue: string | null): [string, NpcDef] =>
  [id, { id, name, aliases, attitude, clue }]

export const npcs: Record<string, NpcDef> = Object.fromEntries([
  npc('sabel', 'Sabel Quist', ['sabel', 'quist', 'listener'], 0, 'officeOrders'),
  npc('maud', 'Maud Brannock', ['maud', 'brannock', 'keeper'], 0, 'rationLine'),
  npc('kit', 'Kit Osei', ['kit', 'osei', 'salvager'], 0, 'campPlan'),
  npc('tuck', 'Tuck', ['tuck', 'caretaker', 'caretaker unit'], 1, 'podCount'),
  npc('dov', 'Dov Renn', ['dov', 'renn', 'hauler'], -1, 'noDepartures'),
  npc('ansel', 'Ansel Vey', ['ansel', 'vey', 'answerer'], 2, 'anselStory'),
])
