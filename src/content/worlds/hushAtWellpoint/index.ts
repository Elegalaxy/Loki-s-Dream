// The Hush at Wellpoint put together as a world the game can run.

import type { WorldContent } from '../../types.ts'
import { beats, endings, ranks } from './beats.ts'
import { bible } from './bible.ts'
import { enemies } from './enemies.ts'
import { items, skills, startItems, survivalRewards } from './items.ts'
import { clues, doors, locations } from './locations.ts'
import { npcs } from './npcs.ts'
import { options } from './options.ts'
import { story } from './story.ts'
import { labels } from './templates.ts'

export const hushAtWellpoint: WorldContent = {
  world: {
    id: 'hushAtWellpoint',
    name: 'The Hush at Wellpoint',
    startLocationId: 'oldJetty',
    respawnLocationId: 'inn',
    startItems,
    locations,
    npcs,
    enemies,
    items,
    skills,
    clues,
    doors,
    beats,
    ranks,
    endings,
    options,
    labels,
    survivalRewards,
  },
  story,
  bible,
  factions: ['Council of Five', 'Sober Brethren', 'Wellpoint'],
  remembered: [],
  cityNames: ['Wellpoint', 'the town', 'the village'],
}
