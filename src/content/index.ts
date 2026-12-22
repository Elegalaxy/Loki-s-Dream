// The worlds the game ships with: the engine's data, the narrator's bible and
// the plain words used when no model narrates.

import type { WorldDef } from '../sim/types.ts'
import { beats, endings, ranks, story } from './worlds/ebbDoors/beats.ts'
import { bible } from './worlds/ebbDoors/bible.ts'
import { enemies } from './worlds/ebbDoors/enemies.ts'
import { items, skills, startItems, survivalRewards } from './worlds/ebbDoors/items.ts'
import { clues, doors, locations } from './worlds/ebbDoors/locations.ts'
import { npcs } from './worlds/ebbDoors/npcs.ts'
import { options } from './worlds/ebbDoors/options.ts'
import type { StoryText } from './worlds/ebbDoors/story.ts'
import { labels } from './worlds/ebbDoors/templates.ts'

export interface WorldContent {
  world: WorldDef
  story: StoryText
  bible: string
  /** Named in the bible, but with no rules of their own. */
  factions: string[]
  /** People the narrator may name from memory when they are not there. */
  remembered: string[]
  /** What the whole city is called, a fair answer to where a passage ends up. */
  cityNames: string[]
}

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
