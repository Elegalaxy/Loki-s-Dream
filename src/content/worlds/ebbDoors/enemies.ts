// What waits behind the doors (plan section 2.6). Threat sets the damage and
// toughness the hits it takes. Names carry no article: the text adds "the".

import type { EnemyDef } from '../../../sim/types.ts'

const enemy = (id: string, name: string, aliases: string[], threat: number, toughness: number): [string, EnemyDef] =>
  [id, { id, name, aliases, threat, toughness }]

export const enemies: Record<string, EnemyDef> = Object.fromEntries([
  enemy('siltCrab', 'silt crab', ['crab', 'silt crabs'], 1, 1),
  enemy('drownedPorter', 'drowned porter', ['porter'], 2, 2),
  enemy('mirrorEel', 'mirror eel', ['eel'], 2, 2),
  enemy('doorLeech', 'door leech', ['leech'], 3, 2),
  enemy('bellWraith', 'bell wraith', ['wraith'], 3, 3),
  enemy('lamplessDiver', 'lampless diver', ['lampless'], 4, 3),
  enemy('undertow', 'Undertow', ['the undertow'], 5, 4),
])
