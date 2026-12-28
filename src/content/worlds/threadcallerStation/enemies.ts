// What waits past the gates of Threadcaller Station. Threat sets the damage and
// toughness the hits it takes. Names carry no article: the text adds "the".

import type { EnemyDef } from '../../../sim/types.ts'

const enemy = (id: string, name: string, aliases: string[], threat: number, toughness: number): [string, EnemyDef] =>
  [id, { id, name, aliases, threat, toughness }]

export const enemies: Record<string, EnemyDef> = Object.fromEntries([
  enemy('hullMite', 'hull mite', ['mite'], 1, 1),
  enemy('staticMoth', 'static moth', ['moth'], 2, 1),
  enemy('cargoWalker', 'cargo walker', ['walker'], 2, 1),
  enemy('spliceWorm', 'splice worm', ['worm'], 3, 1),
  enemy('hollowSuit', 'hollow suit', ['walking suit'], 3, 1),
  enemy('mastSentinel', 'mast sentinel', ['sentinel'], 4, 1),
  enemy('overhum', 'Overhum', ['the overhum'], 5, 2),
])
