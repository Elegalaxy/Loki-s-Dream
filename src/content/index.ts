// The worlds the game ships with: the engine's data, the narrator's bible and
// the plain words used when no model narrates. `worlds` can be picked by the
// player; `drafts` are not finished and are offered only by `?drafts` in development.

import { beats, endings, ranks, story } from './worlds/ebbDoors/beats.ts'
import { bible } from './worlds/ebbDoors/bible.ts'
import { enemies } from './worlds/ebbDoors/enemies.ts'
import { items, skills, startItems, survivalRewards } from './worlds/ebbDoors/items.ts'
import { clues, doors, locations } from './worlds/ebbDoors/locations.ts'
import { npcs } from './worlds/ebbDoors/npcs.ts'
import { options } from './worlds/ebbDoors/options.ts'
import { labels } from './worlds/ebbDoors/templates.ts'
import { emberedSpire } from './worlds/emberedSpire/index.ts'
import { threadcallerStation } from './worlds/threadcallerStation/index.ts'
import { hushAtWellpoint } from './worlds/hushAtWellpoint/index.ts'
import type { WorldContent } from './types.ts'

export type { WorldContent } from './types.ts'
export { emberedSpire } from './worlds/emberedSpire/index.ts'
export { threadcallerStation } from './worlds/threadcallerStation/index.ts'
export { hushAtWellpoint } from './worlds/hushAtWellpoint/index.ts'

export const ebbDoors: WorldContent = {
  world: {
    id: 'ebbDoors',
    name: 'The Ebb Doors',
    startLocationId: 'steps',
    respawnLocationId: 'flameHouse',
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
  factions: ['Licensing Office', 'Snuffers', 'Divers', 'Carrow Quay'],
  remembered: ['ness'],
  cityNames: ['Carrow Quay', 'the city', 'the quay'],
}

export const worlds: WorldContent[] = [ebbDoors, emberedSpire, threadcallerStation, hushAtWellpoint]
export const drafts: WorldContent[] = []
