// The people of The Hush at Wellpoint, with the attitude each starts at and the
// clue each gives up when talked round.

import type { NpcDef } from '../../../sim/types.ts'

const npc = (id: string, name: string, aliases: string[], attitude: number, clue: string | null): [string, NpcDef] =>
  [id, { id, name, aliases, attitude, clue }]

export const npcs: Record<string, NpcDef> = Object.fromEntries([
  npc('crole', 'Obed Crole', ['obed', 'crole', 'reeve'], 0, 'sweetWells'),
  npc('stott', 'Amery Stott', ['amery', 'stott', 'brother'], 0, 'struckNames'),
  npc('lusk', 'Percy Lusk', ['percy', 'lusk', 'traveller'], -1, 'dugRoad'),
  npc('gedge', 'Hester Gedge', ['hester', 'gedge', 'innkeeper'], 1, 'guestBook'),
  npc('wim', 'Wim', ['wim', 'boy'], 0, 'stepCount'),
  npc('nan', 'Nan Ockley', ['nan', 'ockley', 'postmistress'], 2, 'nanLetter'),
])
