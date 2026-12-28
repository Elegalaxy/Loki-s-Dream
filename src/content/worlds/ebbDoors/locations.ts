// The places of The Ebb Doors (plan section 2.6): six in the city, then five
// doors of three rooms each. Every location keeps at least one exit that no flag
// guards, so a scene can never run short of choices. Doors open as the beats set
// their flags, and each door's last room is safe to stand in, so that what has to
// be decided there can be.

import type { ClueDef, DoorDef, ExitDef, LocationDef } from '../../../sim/types.ts'

const open = (to: string): ExitDef => ({ to, requiresFlag: null })
const after = (flag: string, to: string): ExitDef => ({ to, requiresFlag: flag })

type Patch = Partial<Omit<LocationDef, 'id' | 'name' | 'aliases' | 'exits'>>

function city(id: string, name: string, aliases: string[], exits: ExitDef[], patch: Patch): LocationDef {
  return { id, name, aliases, zone: 'city', doorId: null, difficulty: null, exits, npcs: [], enemies: [], items: [], clues: [], ...patch }
}

function room(doorId: string, id: string, name: string, aliases: string[], exits: ExitDef[], patch: Patch): LocationDef {
  return { ...city(id, name, aliases, exits, patch), zone: 'dive', doorId }
}

export const locations: Record<string, LocationDef> = Object.fromEntries(
  [
    // --- Carrow Quay ---------------------------------------------------------
    city(
      'steps', 'the Steps', ['steps', 'stairs', 'harbour steps'],
      [open('licensingHall'), open('snuffersRow'), open('flameHouse'), open('gullLoft'), open('flats')],
      { clues: ['tideTables', 'emptyBerths'] },
    ),
    city('licensingHall', 'the Licensing Hall', ['licensing hall', 'hall', 'office'], [open('steps')], {
      npcs: ['odile', 'bram'],
      items: ['officeSeal'],
      clues: ['missingPages', 'bramsLedger'],
    }),
    city('snuffersRow', "Snuffers' Row", ['row', 'market', 'snuffers row'], [open('steps')], {
      npcs: ['wick'],
      items: ['lampOil', 'smugglerToken'],
      clues: ['wickTrade', 'blackSalvage'],
    }),
    city('flameHouse', 'the Flame House', ['flame house', 'flames'], [open('steps')], {
      npcs: ['pell'],
      clues: ['coldHooks', 'keeperTally'],
    }),
    city('gullLoft', 'the Gull Loft', ['gull loft', 'loft', 'my room', 'home'], [open('steps')], {
      npcs: ['ness'],
      npcWhen: { ness: { requires: 'ness:rescued', unless: [] } },
      items: ['salve'],
      clues: ['nessBunk', 'crewNotes'],
    }),
    city(
      'flats', 'the Flats', ['flats', 'seabed', 'sands'],
      [
        open('steps'),
        open('lowSill'),
        after('debt:owed', 'tollArch'),
        after('debt:worked', 'wrongPorch'),
        after('sides:open', 'lampStairs'),
        after('lantern:found', 'lastThreshold'),
      ],
      { npcs: ['hask'], items: ['rope'], clues: ['dragMarks', 'doorOrder'] },
    ),

    // --- The Low Door: the first dive ---------------------------------------
    room('lowDoor', 'lowSill', 'the Low Sill', ['low sill', 'sill'], [open('flats'), open('lowNet')], {
      items: ['chalkMap'],
      clues: ['crewChalk'],
    }),
    room('lowDoor', 'lowNet', 'the Net Cellar', ['net cellar', 'cellar'], [open('lowSill'), open('lowWell')], {
      enemies: ['siltCrab'],
      items: ['pryBar'],
      clues: ['cutNets'],
    }),
    room('lowDoor', 'lowWell', 'the Salt Well', ['salt well', 'well'], [open('lowNet')], {
      clues: ['threeLamps', 'slammedLid'],
    }),

    // --- The Toll Door -------------------------------------------------------
    room('tollDoor', 'tollArch', 'the Toll Arch', ['toll arch', 'arch'], [open('flats'), open('tollGallery')], {
      enemies: ['siltCrab'],
      clues: ['oldToll'],
    }),
    room('tollDoor', 'tollGallery', 'the Counting Gallery', ['counting gallery', 'gallery'], [open('tollArch'), open('tollStrong')], {
      enemies: ['drownedPorter'],
      items: ['tideGlass'],
      clues: ['porterRounds'],
    }),
    room('tollDoor', 'tollStrong', 'the Strongroom', ['strongroom', 'vault'], [open('tollGallery')], {
      difficulty: 'hard',
      items: ['salve'],
      clues: ['officeChests', 'bramsMark'],
    }),

    // --- The Wrongway Door ---------------------------------------------------
    room('wrongwayDoor', 'wrongPorch', 'the Wrongway Porch', ['wrongway porch', 'porch'], [open('flats'), open('wrongKeys')], {
      difficulty: 'hard',
      enemies: ['mirrorEel'],
      clues: ['backwardTracks'],
    }),
    room('wrongwayDoor', 'wrongKeys', 'the Key Room', ['key room'], [open('wrongPorch'), open('wrongHinge')], {
      difficulty: 'hard',
      enemies: ['doorLeech'],
      items: ['harbourKey'],
      clues: ['filedKeys'],
    }),
    room('wrongwayDoor', 'wrongHinge', 'the Hinge Room', ['hinge room', 'hinges'], [open('wrongKeys')], {
      difficulty: 'hard',
      items: ['snuffedWick'],
      clues: ['cityHinges', 'freshOil'],
    }),

    // --- The Lantern Door ----------------------------------------------------
    room('lanternDoor', 'lampStairs', 'the Lamp Stairs', ['lamp stairs'], [open('flats'), open('lampChoir')], {
      difficulty: 'hard',
      enemies: ['bellWraith'],
      items: ['salve'],
      clues: ['deadLamps'],
    }),
    room('lanternDoor', 'lampChoir', 'the Bell Choir', ['bell choir', 'choir'], [open('lampStairs'), open('lampHollow')], {
      difficulty: 'extreme',
      enemies: ['lamplessDiver'],
      clues: ['ringingCode'],
    }),
    room('lanternDoor', 'lampHollow', 'the Lamp Hollow', ['lamp hollow', 'hollow'], [open('lampChoir')], {
      difficulty: 'hard',
      npcs: ['ness'],
      npcWhen: { ness: { requires: null, unless: ['ness:rescued'] } },
      clues: ['nessFlame'],
    }),

    // --- The Last Door -------------------------------------------------------
    room('lastDoor', 'lastThreshold', 'the Long Threshold', ['long threshold', 'threshold'], [open('flats'), open('lastNave')], {
      difficulty: 'extreme',
      enemies: ['lamplessDiver'],
      items: ['tideGlass'],
      clues: ['firstDivers'],
    }),
    room('lastDoor', 'lastNave', 'the Drowned Nave', ['drowned nave', 'nave'], [open('lastThreshold'), open('farSide')], {
      difficulty: 'extreme',
      enemies: ['undertow'],
      clues: ['cityBargain'],
    }),
    room('lastDoor', 'farSide', 'the Far Side', ['far side', 'last frame'], [open('lastNave')], {
      difficulty: 'hard',
      clues: ['insideBolt'],
    }),
  ].map((location) => [location.id, location]),
)

export const doors: Record<string, DoorDef> = {
  lowDoor: { id: 'lowDoor', name: 'the Low Door', aliases: ['low door'], tide: 16 },
  tollDoor: { id: 'tollDoor', name: 'the Toll Door', aliases: ['toll door'], tide: 14 },
  wrongwayDoor: { id: 'wrongwayDoor', name: 'the Wrongway Door', aliases: ['wrongway door'], tide: 14 },
  lanternDoor: { id: 'lanternDoor', name: 'the Lantern Door', aliases: ['lantern door'], tide: 12 },
  lastDoor: { id: 'lastDoor', name: 'the Last Door', aliases: ['last door'], tide: 14 },
}

// A clue reads on from "you learn that".
const clue = (id: string, text: string): [string, ClueDef] => [id, { id, text }]

export const clues: Record<string, ClueDef> = Object.fromEntries([
  clue('tideTables', 'the posted tide tables were corrected by hand, always in the office’s favour'),
  clue('emptyBerths', 'more diving boats lie idle this season than the office admits'),
  clue('missingPages', 'pages are cut out of the door register for the week your crew went down'),
  clue('bramsLedger', 'Bram Tolley filed the charge against you before you had surfaced'),
  clue('wickTrade', 'someone on the Row has been buying lamp snuffers by the dozen'),
  clue('blackSalvage', 'salvage from a sealed door is being sold two stalls down'),
  clue('coldHooks', 'the hooks for your crew’s flames are clean, with no soot from a slow death'),
  clue('keeperTally', 'the flame tally was altered on the night of the dive'),
  clue('nessBunk', 'Ness packed spare oil the night before, as if she expected to be gone long'),
  clue('crewNotes', 'your crew had been asking who else held keys to the Flame House'),
  clue('dragMarks', 'something heavy was dragged from the city toward the doors, not away from them'),
  clue('doorOrder', 'the doors are surfacing closer to the harbour wall each month'),
  clue('crewChalk', 'your crew’s chalk marks point deeper, then stop'),
  clue('cutNets', 'the old nets were cut from the far side with a diver’s blade'),
  clue('threeLamps', 'three lamps went out at once here, which no tide does'),
  clue('slammedLid', 'the lid of the well was shut from above'),
  clue('oldToll', 'the city once charged the drowned to pass this arch'),
  clue('porterRounds', 'the drowned porter walks the same round and never looks behind him'),
  clue('officeChests', 'the chests here carry the Licensing Office’s wax from this year'),
  clue('bramsMark', 'the newest inventory is signed with Bram Tolley’s initials'),
  clue('backwardTracks', 'the boot prints lead in from the back of the door and not from its mouth'),
  clue('filedKeys', 'one key was freshly copied and the file dust still clings to it'),
  clue('cityHinges', 'this door was opened from the city side'),
  clue('freshOil', 'the hinge oil is the kind sold only on Snuffers’ Row'),
  clue('deadLamps', 'the dead lamps on the stairs were pinched out, not drowned'),
  clue('ringingCode', 'the bells ring out the licence numbers of lost divers'),
  clue('nessFlame', 'Ness has kept her lantern alive by feeding it scraps of her own memory'),
  clue('firstDivers', 'the first licences were written to feed the doors, not to clear them'),
  clue('cityBargain', 'the city stays rich for as long as the doors stay open'),
  clue('insideBolt', 'the last door has a bolt, and it is on this side only'),
])
