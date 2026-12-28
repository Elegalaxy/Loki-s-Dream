// What waits under Wellpoint. Threat sets the damage and toughness the hits it
// takes. Names carry no article: the text adds "the".

import type { EnemyDef } from '../../../sim/types.ts'

const enemy = (id: string, name: string, aliases: string[], threat: number, toughness: number): [string, EnemyDef] =>
  [id, { id, name, aliases, threat, toughness }]

export const enemies: Record<string, EnemyDef> = Object.fromEntries([
  enemy('brineLouse', 'brine louse', ['louse'], 1, 1),
  enemy('hagfishKnot', 'hagfish knot', ['hagfish'], 2, 1),
  enemy('wrackCrawler', 'wrack crawler', ['crawler'], 2, 1),
  enemy('netShroud', 'net shroud', ['shroud'], 3, 1),
  enemy('paleWader', 'pale wader', ['wader'], 3, 1),
  enemy('greyVerger', 'grey verger', ['verger'], 4, 1),
  enemy('oldMutter', 'Old Mutter', ['the old mutter'], 5, 2),
])
