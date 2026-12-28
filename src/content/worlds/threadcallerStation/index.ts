// Threadcaller Station put together as a world the game can run.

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

export const threadcallerStation: WorldContent = {
  world: {
    id: 'threadcallerStation',
    name: 'Threadcaller Station',
    startLocationId: 'sleepPod',
    respawnLocationId: 'sleepPod',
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
  factions: ['Listening Office', 'Free Habitats', 'Marrin Haulage', 'Ring', 'Threadcaller Station'],
  remembered: [],
  cityNames: ['the Ring', 'the station', 'Threadcaller Station'],
}
