// The places of The Hush at Wellpoint (design section 12.4): six along one
// street from the sea to the cliff, then five gates hanging off both ends of it.
// Every location keeps at least one exit that no flag guards. Gates open as
// beats and decisions set their flags, one underground passage joins the Salting
// House to Greypool Well, and no name holds another thing's name.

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
    // --- The town, from the sea end to the cliff end -------------------------
    city(
      'oldJetty', 'the Old Jetty', ['old jetty', 'jetty'],
      [
        open('inn'),
        open('ironGrate'),
        // Either way of settling the slip opens the last gate.
        after('slip:hers', 'thirdStep'),
        after('slip:yours', 'thirdStep'),
      ],
      { npcs: ['wim'], items: ['pocketWatch'], clues: ['noBoat', 'stepCount'] },
    ),
    city('inn', 'the Crooked Inn', ['crooked inn', 'inn'], [open('oldJetty'), open('square')], {
      npcs: ['gedge'],
      items: ['bitterTonic'],
      clues: ['warmBed', 'guestBook'],
    }),
    city(
      'square', 'Well Square', ['well square', 'square'],
      [open('inn'), open('chapel'), open('postOffice'), after('basket:carried', 'ironRungs'), after('side:council', 'pumpShaft')],
      { npcs: ['lusk'], clues: ['sweetWells'] },
    ),
    city('postOffice', 'the Post Office', ['post office'], [open('square')], {
      npcs: ['crole', 'nan'],
      npcWhen: { nan: { requires: 'slip:yours', unless: [] } },
      items: ['blackArmband'],
      clues: ['copiedLetters', 'oneWire'],
    }),
    city(
      'chapel', 'Wellpoint Chapel', ['wellpoint chapel', 'chapel'],
      [open('square'), open('cliffRoad'), after('side:brethren', 'cryptStair')],
      { npcs: ['stott'], items: ['blueRibbon'], clues: ['tiedBell', 'struckNames'] },
    ),
    city('cliffRoad', 'the Cliff Road', ['cliff road', 'cliffs'], [open('chapel'), after('share:owed', 'guttingFloor')], {
      items: ['hurricaneLamp'],
      clues: ['dugRoad', 'fullNets'],
    }),

    // --- The Shore Drain -----------------------------------------------------
    room('shoreDrain', 'ironGrate', 'the Iron Grate', ['iron grate', 'grate'], [open('oldJetty'), open('weedRun')], {
      items: ['sackWraps'],
      clues: ['grateMarks'],
    }),
    room('shoreDrain', 'weedRun', 'the Weed Run', ['weed run'], [open('ironGrate'), open('blackCistern')], {
      enemies: ['brineLouse'],
      items: ['boatHook'],
      clues: ['smallPrints'],
    }),
    room('shoreDrain', 'blackCistern', 'the Black Cistern', ['black cistern', 'cistern'], [open('weedRun')], {
      clues: ['heardName'],
    }),

    // --- The Salting House ---------------------------------------------------
    room('saltingHouse', 'guttingFloor', 'the Gutting Floor', ['gutting floor'], [open('cliffRoad'), open('smokeLoft')], {
      enemies: ['brineLouse'],
      clues: ['fiveBaskets'],
    }),
    room('saltingHouse', 'smokeLoft', 'the Smoke Loft', ['smoke loft', 'loft'], [open('guttingFloor'), open('brineCellar')], {
      enemies: ['hagfishKnot'],
      items: ['waxPlugs'],
      clues: ['tradeNames'],
    }),
    room(
      'saltingHouse', 'brineCellar', 'the Brine Cellar', ['brine cellar', 'cellar'],
      [open('smokeLoft'), after('basket:carried', 'wetLedge')],
      { difficulty: 'hard', items: ['bitterTonic'], clues: ['lightBasket'] },
    ),

    // --- Greypool Well: also reached from the Brine Cellar -------------------
    room('greypool', 'ironRungs', 'the Long Rungs', ['long rungs', 'rungs'], [open('square'), open('wetLedge')], {
      difficulty: 'hard',
      enemies: ['wrackCrawler'],
      clues: ['wornRungs'],
    }),
    room(
      'greypool', 'wetLedge', 'the Wet Ledge', ['wet ledge', 'ledge'],
      [open('ironRungs'), open('offeringFloor'), after('basket:carried', 'brineCellar')],
      { difficulty: 'hard', enemies: ['netShroud'], items: ['smallShoe'], clues: ['earlyEcho'] },
    ),
    room('greypool', 'offeringFloor', 'the Offering Floor', ['offering floor'], [open('wetLedge')], {
      difficulty: 'hard',
      items: ['nameSlip'],
      clues: ['namedSlips', 'sameHand'],
    }),

    // --- The Vaults: two ways down, one for each side ------------------------
    room('vaults', 'pumpShaft', 'the Pump Shaft', ['pump shaft', 'shaft'], [open('square'), open('boneGallery')], {
      difficulty: 'hard',
      enemies: ['paleWader'],
      items: ['bitterTonic'],
      clues: ['pumpLedger'],
    }),
    room('vaults', 'cryptStair', 'the Crypt Stair', ['crypt stair', 'crypt'], [open('chapel'), open('boneGallery')], {
      difficulty: 'hard',
      enemies: ['netShroud'],
      items: ['bitterTonic'],
      clues: ['twiceTried'],
    }),
    room(
      'vaults', 'boneGallery', 'the Bone Gallery', ['bone gallery', 'gallery'],
      [open('tallyRoom'), after('side:council', 'pumpShaft'), after('side:brethren', 'cryptStair')],
      { difficulty: 'extreme', enemies: ['greyVerger'], clues: ['boundMouths'] },
    ),
    room('vaults', 'tallyRoom', 'the Tally Room', ['tally room'], [open('boneGallery')], {
      difficulty: 'hard',
      npcs: ['nan'],
      npcWhen: { nan: { requires: null, unless: ['slip:hers', 'slip:yours'] } },
      clues: ['drawnBoy', 'nanLetter'],
    }),

    // --- The Under Strand: down from the Old Jetty ---------------------------
    room('strand', 'thirdStep', 'the Third Step', ['third step', 'step'], [open('oldJetty'), open('wrackField')], {
      difficulty: 'extreme',
      enemies: ['greyVerger'],
      items: ['waxPlugs'],
      clues: ['longStair'],
    }),
    room('strand', 'wrackField', 'the Wrack Field', ['wrack field', 'field'], [open('thirdStep'), open('deepEar')], {
      difficulty: 'extreme',
      enemies: ['oldMutter'],
      clues: ['leftThings'],
    }),
    room('strand', 'deepEar', 'the Deep Ear', ['deep ear', 'ear'], [open('wrackField')], {
      difficulty: 'hard',
      clues: ['anyName'],
    }),
  ].map((location) => [location.id, location]),
)

export const doors: Record<string, DoorDef> = {
  shoreDrain: { id: 'shoreDrain', name: 'the Shore Drain', aliases: ['shore drain', 'drain'], tide: 16 },
  saltingHouse: { id: 'saltingHouse', name: 'the Salting House', aliases: ['salting house'], tide: 14 },
  greypool: { id: 'greypool', name: 'Greypool Well', aliases: ['greypool well', 'greypool', 'well'], tide: 14 },
  vaults: { id: 'vaults', name: 'the Vaults', aliases: ['vaults'], tide: 12 },
  strand: { id: 'strand', name: 'the Under Strand', aliases: ['under strand', 'strand'], tide: 14 },
}

// A clue reads on from "you learn that". Together they build one chain: the boat
// will not come back, the wells knew your name untold, names are fed to them on
// slips, your slip is in the hand of your letter, Nan wrote so that your name
// could stand for her grandson's, and what listens takes any name spoken to it.
const clue = (id: string, text: string): [string, ClueDef] => [id, { id, text }]

export const clues: Record<string, ClueDef> = Object.fromEntries([
  clue('noBoat', 'the boat that brought you is not due again, and nobody asked it to wait'),
  clue('stepCount', 'someone chalks the tide on the jetty steps every night and stops at the third'),
  clue('warmBed', 'your bed was aired before you knew you were coming'),
  clue('guestBook', 'the guest book holds many arrivals and no departures'),
  clue('sweetWells', 'all seven wells give sweet water a few yards from the salt sea'),
  clue('copiedLetters', 'there are carbons here of letters offering a clerk’s place, each to a different name'),
  clue('oneWire', 'the telephone wire out of town runs only as far as the cliff'),
  clue('tiedBell', 'the chapel bell has had its clapper tied for years'),
  clue('struckNames', 'names are struck out of the baptism book and never spoken again'),
  clue('dugRoad', 'the road out has been dug away from this side'),
  clue('fullNets', 'the catch comes in full the morning after a stranger lands'),
  clue('grateMarks', 'small hands have scratched a count inside the grate'),
  clue('smallPrints', 'the prints of small bare feet go down the drain and come back up'),
  clue('heardName', 'the water here knows your name, though nobody in this town has heard it from you'),
  clue('fiveBaskets', 'five baskets stand ready, one for each elder'),
  clue('tradeNames', 'the people who work here call one another by their trades and never by name'),
  clue('lightBasket', 'the Council’s basket holds nothing heavier than folded paper'),
  clue('wornRungs', 'the rungs are worn bright by many careful trips'),
  clue('earlyEcho', 'the wall of the well answers you a moment before you speak'),
  clue('namedSlips', 'the floor is deep in slips, each with a name, and the newest is yours'),
  clue('sameHand', 'your slip is written in the same hand as your letter'),
  clue('pumpLedger', 'the Council pays a fee for every name, as a note beside the pump gauge shows'),
  clue('twiceTried', 'the Brethren have tried twice to stop it, and each time a child went missing'),
  clue('boundMouths', 'the old elders lie here with their mouths bound shut'),
  clue('drawnBoy', 'at midwinter the boy’s name was drawn, then struck through'),
  clue('nanLetter', 'Nan Ockley wrote to you so that your name could go down in place of her grandson’s'),
  clue('longStair', 'below the third step the stair goes on a long way under the sea'),
  clue('leftThings', 'the weed is hung with the belongings of people who came and did not leave'),
  clue('anyName', 'whatever listens takes any name spoken to it, no matter who speaks'),
])
