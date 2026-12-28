// The places of Threadcaller Station (design section 12.3): six on the Ring, then
// five gates. Every location keeps at least one exit that no flag guards. Gates
// open as beats and decisions set their flags, the Archive Bay has a one-way
// chute, and no name holds another thing's name.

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
    // --- The Ring -----------------------------------------------------------
    city(
      'sleepPod', 'the Long Sleep Pod', ['long sleep pod', 'sleep pod', 'pod'],
      [open('galley'), open('junction'), open('armLock')],
      {
        npcs: ['tuck', 'ansel'],
        npcWhen: { ansel: { requires: 'ansel:relieved', unless: [] } },
        items: ['safetyTether'],
        clues: ['podCount', 'warmBlanket'],
      },
    ),
    city('galley', 'the Ring Galley', ['ring galley', 'galley', 'long table'], [open('sleepPod'), open('storesCage')], {
      npcs: ['dov'],
      items: ['heatGel'],
      clues: ['setPlace', 'noDepartures'],
    }),
    city(
      'storesCage', 'the Stores Cage', ['stores cage', 'stores', 'cage'],
      [open('galley'), open('junction'), after('roll:doubled', 'frostDoor')],
      { npcs: ['maud'], items: ['ringChit'], clues: ['rationLine', 'shutParts'] },
    ),
    city(
      'junction', 'the Spoke Junction', ['spoke junction', 'junction', 'spokes'],
      [open('sleepPod'), open('storesCage'), open('salvageCamp'), after('name:struck', 'listeningPost')],
      { clues: ['oneName', 'wrongSpin'] },
    ),
    city(
      'salvageCamp', 'the Salvage Camp', ['salvage camp', 'camp'],
      [open('junction'), after('side:habitats', 'outerHull')],
      { npcs: ['kit'], items: ['inspectionLamp'], clues: ['campPlan', 'hullPrints'] },
    ),
    city(
      'listeningPost', 'the Listening Post', ['listening post', 'post'],
      [
        open('junction'),
        open('sortingFloor'),
        after('side:office', 'officeStair'),
        // Either way of settling Ansel opens the last gate.
        after('ansel:relieved', 'turningGate'),
        after('ansel:answering', 'turningGate'),
      ],
      { npcs: ['sabel'], items: ['officePass'], clues: ['officeOrders', 'agelessTapes'] },
    ),

    // --- The Supply Arm -----------------------------------------------------
    room('supplyArm', 'armLock', 'the Arm Lock', ['arm lock'], [open('sleepPod'), open('cargoSpine')], {
      items: ['gripSoles'],
      clues: ['undockOrder'],
    }),
    room('supplyArm', 'cargoSpine', 'the Cargo Spine', ['cargo spine'], [open('armLock'), open('emptyBerth')], {
      enemies: ['hullMite'],
      items: ['hatchBar'],
      clues: ['sameCrates'],
    }),
    room('supplyArm', 'emptyBerth', 'the Empty Berth', ['empty berth', 'berth'], [open('cargoSpine')], {
      clues: ['dockScars'],
    }),

    // --- The Muster Deck ----------------------------------------------------
    room('musterDeck', 'frostDoor', 'the Frost Door', ['frost door'], [open('storesCage'), open('bunkRows')], {
      enemies: ['hullMite'],
      clues: ['scrapedFrost'],
    }),
    room('musterDeck', 'bunkRows', 'the Bunk Rows', ['bunk rows', 'bunks'], [open('frostDoor'), open('musterBoard')], {
      enemies: ['staticMoth'],
      items: ['chargeCell'],
      clues: ['oneBunk'],
    }),
    room('musterDeck', 'musterBoard', 'the Muster Board', ['muster board', 'board'], [open('bunkRows')], {
      difficulty: 'hard',
      items: ['heatGel'],
      clues: ['manyEntries'],
    }),

    // --- The Archive Bay: a chute drops from the desk back to the floor ------
    room('archiveBay', 'sortingFloor', 'the Sorting Floor', ['sorting floor'], [open('listeningPost'), open('sealedStacks')], {
      difficulty: 'hard',
      enemies: ['cargoWalker'],
      clues: ['oneAddress'],
    }),
    room('archiveBay', 'sealedStacks', 'the Sealed Stacks', ['sealed stacks', 'stacks'], [open('sortingFloor'), open('replyDesk')], {
      difficulty: 'hard',
      enemies: ['spliceWorm'],
      items: ['blankSpool'],
      clues: ['sameQuestion'],
    }),
    room('archiveBay', 'replyDesk', 'the Reply Desk', ['reply desk', 'desk'], [open('sealedStacks'), open('sortingFloor')], {
      difficulty: 'hard',
      items: ['unsentReply'],
      clues: ['yourHand', 'freshInk'],
    }),

    // --- The Antenna Mast: two ways up, one for each side -------------------
    room('antennaMast', 'officeStair', 'the Office Stair', ['office stair', 'stair'], [open('listeningPost'), open('mastGallery')], {
      difficulty: 'hard',
      enemies: ['hollowSuit'],
      items: ['heatGel'],
      clues: ['officeNotes'],
    }),
    room('antennaMast', 'outerHull', 'the Outer Hull', ['outer hull', 'hull'], [open('salvageCamp'), open('mastGallery')], {
      difficulty: 'hard',
      enemies: ['spliceWorm'],
      items: ['heatGel'],
      clues: ['mendedLine'],
    }),
    room(
      'antennaMast', 'mastGallery', 'the Mast Gallery', ['mast gallery', 'gallery'],
      [open('answeringRoom'), after('side:office', 'officeStair'), after('side:habitats', 'outerHull')],
      { difficulty: 'extreme', enemies: ['mastSentinel'], clues: ['twoCups'] },
    ),
    room('antennaMast', 'answeringRoom', 'the Answering Room', ['answering room'], [open('mastGallery')], {
      difficulty: 'hard',
      npcs: ['ansel'],
      npcWhen: { ansel: { requires: null, unless: ['ansel:relieved', 'ansel:answering'] } },
      clues: ['anselStory'],
    }),

    // --- The Far Lattice ----------------------------------------------------
    room('farLattice', 'turningGate', 'the Turning Gate', ['turning gate'], [open('listeningPost'), open('quietSpan')], {
      difficulty: 'extreme',
      enemies: ['mastSentinel'],
      items: ['chargeCell'],
      clues: ['keptThreads'],
    }),
    room('farLattice', 'quietSpan', 'the Quiet Span', ['quiet span', 'span'], [open('turningGate'), open('openLine')], {
      difficulty: 'extreme',
      enemies: ['overhum'],
      clues: ['noEndings'],
    }),
    room('farLattice', 'openLine', 'the Open Line', ['open line', 'line'], [open('quietSpan')], {
      difficulty: 'hard',
      clues: ['lastQuestion'],
    }),
  ].map((location) => [location.id, location]),
)

export const doors: Record<string, DoorDef> = {
  supplyArm: { id: 'supplyArm', name: 'the Supply Arm', aliases: ['supply arm', 'arm'], tide: 16 },
  musterDeck: { id: 'musterDeck', name: 'the Muster Deck', aliases: ['muster deck', 'deck'], tide: 14 },
  archiveBay: { id: 'archiveBay', name: 'the Archive Bay', aliases: ['archive bay', 'archive'], tide: 14 },
  antennaMast: { id: 'antennaMast', name: 'the Antenna Mast', aliases: ['antenna mast', 'mast'], tide: 12 },
  farLattice: { id: 'farLattice', name: 'the Far Lattice', aliases: ['far lattice', 'lattice'], tide: 14 },
}

// A clue reads on from "you learn that". Together they build one chain: your ship
// left on your own order, the station already counts you, the replies are in your
// hand, you have been woken many times, the answerer is an earlier you, and the
// far end does not know what an ending is.
const clue = (id: string, text: string): [string, ClueDef] => [id, { id, text }]

export const clues: Record<string, ClueDef> = Object.fromEntries([
  clue('podCount', 'the counter on the pod has been scratched out, more than once and by the same hand'),
  clue('warmBlanket', 'the blanket here was cut to your size before you came'),
  clue('setPlace', 'a place is laid for you at the long table every night'),
  clue('noDepartures', 'no ship has taken anyone off this station in twenty years'),
  clue('rationLine', 'the stores have issued one ration too many every day for twenty years'),
  clue('shutParts', 'Marrin Haulage still sends parts to a station it says is shut'),
  clue('oneName', 'the inner doors keep a list of names and will not open twice for the same one'),
  clue('wrongSpin', 'the antenna turns against the spin of the station, and no motor is driving it'),
  clue('campPlan', 'the Free Habitats mean to play the whole archive out loud, to everyone'),
  clue('hullPrints', 'every boot print the salvagers find on the hull is the same size as yours'),
  clue('officeOrders', 'the Listening Office has orders to let nobody else answer the line'),
  clue('agelessTapes', 'the Office has twenty years of tapes of the replies, and the voice on them never ages'),
  clue('undockOrder', 'the order that sent your ship away was given aboard, in your name'),
  clue('sameCrates', 'the crates you came with are stacked here under years of dust'),
  clue('dockScars', 'this berth has not held a ship for twenty years'),
  clue('scrapedFrost', 'the frost on this door was scraped away from the inside'),
  clue('oneBunk', 'only one bunk on this deck has been slept in, and the hair on its pillow is yours'),
  clue('manyEntries', 'your name is on the board again and again, in your own writing, over twenty years'),
  clue('oneAddress', 'the calls of the last twenty years are all addressed to you'),
  clue('sameQuestion', 'every call asks, one way or another, whether you are still there'),
  clue('yourHand', 'the replies are written aboard, in your own handwriting'),
  clue('freshInk', 'the ink on the last reply is still wet'),
  clue('officeNotes', 'the Office has watched you wake time after time and written down how long each of you lasted'),
  clue('mendedLine', 'a cable runs from the pod up to the mast, and it has been mended by hand for years'),
  clue('twoCups', 'someone up here keeps two cups, and one has never been used'),
  clue('anselStory', 'Ansel was you until taking another name, and the far end, missing you, sent you again'),
  clue('keptThreads', 'the far end keeps a thread of everyone it has heard, and pulls on yours'),
  clue('noEndings', 'the far end does not know that a life is meant to finish, so it sends you back'),
  clue('lastQuestion', 'whatever waits on the line will take any answer you give it as the truth'),
])
