// A tiny world for sim tests, which cannot import content.

import type { LocationDef, Stat, WorldDef } from './types.ts'

export const TEST_STATS: Record<Stat, number> = { might: 2, agility: 2, wits: 3, presence: 1 }

function location(id: string, patch: Partial<LocationDef>): LocationDef {
  return {
    id,
    name: id,
    aliases: [],
    zone: 'city',
    doorId: null,
    difficulty: null,
    exits: [],
    npcs: [],
    enemies: [],
    items: [],
    clues: [],
    ...patch,
  }
}

export const TEST_WORLD: WorldDef = {
  id: 'testWorld',
  name: 'Test World',
  startLocationId: 'quay',
  respawnLocationId: 'quay',
  startItems: ['prybar'],
  locations: {
    quay: location('quay', {
      name: 'the Quay',
      exits: [
        { to: 'shed', requiresFlag: null },
        { to: 'cave', requiresFlag: null },
      ],
      npcs: ['keeper'],
      items: ['salve'],
      clues: ['chalkMarks', 'wetRope'],
    }),
    shed: location('shed', {
      name: 'the Shed',
      exits: [
        { to: 'quay', requiresFlag: null },
        { to: 'cave', requiresFlag: 'key:turned' },
      ],
      npcs: ['rival'],
      items: ['tideGlass', 'harbourKey'],
    }),
    cave: location('cave', {
      name: 'the Cave',
      zone: 'dive',
      doorId: 'lowDoor',
      exits: [{ to: 'quay', requiresFlag: null }],
      enemies: ['crab', 'wraith'],
    }),
  },
  npcs: {
    keeper: { id: 'keeper', name: 'Keeper', aliases: [], attitude: 0, clue: 'coldFlame' },
    rival: { id: 'rival', name: 'Rival', aliases: [], attitude: -1, clue: null },
  },
  enemies: {
    crab: { id: 'crab', name: 'silt crab', aliases: ['crab'], threat: 1, toughness: 1 },
    wraith: { id: 'wraith', name: 'bell wraith', aliases: ['wraith'], threat: 5, toughness: 3 },
  },
  items: {
    prybar: { id: 'prybar', name: 'pry bar', aliases: [], story: false, bonus: ['attack', 'take'], use: null },
    salve: { id: 'salve', name: 'salve', aliases: [], story: false, bonus: [], use: { heal: 30, tide: 0 } },
    tideGlass: { id: 'tideGlass', name: 'tide glass', aliases: [], story: false, bonus: [], use: { heal: 0, tide: 2 } },
    pearl: { id: 'pearl', name: 'grey pearl', aliases: [], story: false, bonus: [], use: null },
    stormGlass: { id: 'stormGlass', name: 'storm glass', aliases: [], story: false, bonus: [], use: null },
    harbourKey: { id: 'harbourKey', name: 'harbour key', aliases: [], story: true, bonus: [], use: null },
  },
  skills: {
    keenEye: { id: 'keenEye', name: 'Keen Eye', actions: ['investigate'] },
    softStep: { id: 'softStep', name: 'Soft Step', actions: ['sneak'] },
    coldLungs: { id: 'coldLungs', name: 'Cold Lungs', actions: ['flee'], duringTide: true },
  },
  clues: {
    chalkMarks: { id: 'chalkMarks', text: 'Chalk marks count the tides.' },
    wetRope: { id: 'wetRope', text: 'The rope is still wet.' },
    coldFlame: { id: 'coldFlame', text: 'One flame went cold early.' },
  },
  doors: {
    lowDoor: { id: 'lowDoor', name: 'the Low Door', aliases: [], tide: 16 },
  },
  beats: [
    { id: 'crewLost', name: 'The crew is lost' },
    { id: 'theDebt', name: 'The debt' },
  ],
  options: [
    {
      id: 'leapWraith',
      locationId: 'cave',
      beat: null,
      archetype: 'gambit',
      intent: { action: 'attack', target: 'wraith', item: null },
      label: 'Leap onto the bell wraith',
      damage: { min: 60, max: 90 },
    },
    {
      id: 'tellKeeper',
      locationId: 'quay',
      beat: 'theDebt',
      archetype: 'diplomatic',
      intent: { action: 'talk', target: 'keeper', item: null, manner: 'persuade' },
      label: 'Tell the Keeper everything',
      damage: null,
    },
  ],
  labels: {
    attack: ['Attack the {target}', 'Force the {target} back'],
    defend: ['Hold your guard'],
    flee: ['Run for {target}'],
    sneak: ['Slip away to {target}'],
    study: ['Study the {target}'],
    head: ['Explore toward {target}'],
    push: ['Push on to {target}'],
    rest: ['Rest a while'],
    investigate: ['Search {target}'],
    persuade: ['Win over {target}'],
    intimidate: ['Lean on {target}'],
    deceive: ['Spin {target} a story'],
    ask: ['Ask {target} what they know'],
    take: ['Pocket the {item}', 'Pocket the {target}'],
    use: ['Use the {item}'],
  },
  survivalRewards: { modest: ['pearl'], mythic: ['stormGlass'] },
}
