// What waits past the gates of The Embered Spire. Threat sets the damage and
// toughness the hits it takes. Names carry no article: the text adds "the".

import type { EnemyDef } from '../../../sim/types.ts'

const enemy = (id: string, name: string, aliases: string[], threat: number, toughness: number): [string, EnemyDef] =>
  [id, { id, name, aliases, threat, toughness }]

export const enemies: Record<string, EnemyDef> = Object.fromEntries([
  enemy('cinderRat', 'cinder rat', ['rat', 'cinder rats'], 1, 1),
  enemy('slagHound', 'slag hound', ['hound'], 2, 1),
  enemy('sootWight', 'soot wight', ['wight'], 2, 1),
  enemy('glassAdder', 'glass adder', ['adder'], 3, 1),
  enemy('choirHusk', 'choir husk', ['husk'], 3, 1),
  enemy('ashenWarden', 'ashen warden', ['warden'], 4, 1),
  enemy('crownfire', 'Crownfire', ['the crownfire'], 5, 2),
])
