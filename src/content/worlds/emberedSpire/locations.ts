// The places of The Embered Spire (design section 12.2): six in the city, then
// five gates. Every location keeps at least one exit that no flag guards. Gates
// open as beats and decisions set their flags, and the last room of the Mouth is
// safe to stand in, so that what has to be decided there can be.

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
    // --- The Spire ----------------------------------------------------------
    city(
      'liftAlcove', 'the Lift Alcove', ['lift alcove', 'alcove'],
      [open('ashfields'), open('emberShrine'), open('brassworks'), open('shaftLip')],
      { items: ['ropeLadder'], clues: ['frayedEnd', 'chalkTally'] },
    ),
    city('ashfields', 'the Ashfields', ['ashfields', 'ash fields', 'fields'], [open('liftAlcove')], {
      npcs: ['lasker'],
      items: ['burnBalm'],
      clues: ['unsownNames', 'warmFurrows'],
    }),
    city('emberShrine', 'the Ember Shrine', ['ember shrine', 'shrine'], [open('liftAlcove'), open('brassworks')], {
      npcs: ['quill', 'ilven'],
      npcWhen: { ilven: { requires: 'ilven:down', unless: [] } },
      clues: ['markedCandles', 'shrineCount'],
    }),
    city(
      'brassworks', 'the Brassworks', ['brassworks', 'forges', 'smithy'],
      [
        open('liftAlcove'),
        open('emberShrine'),
        open('sootMarket'),
        after('mark:claimed', 'furnaceMouth'),
        after('pass:earned', 'hangingCathedral'),
      ],
      { npcs: ['dagny'], items: ['guildToken'], clues: ['coldForges', 'liftOrders'] },
    ),
    city(
      'sootMarket', 'the Soot Market', ['soot market', 'market', 'stalls'],
      [open('brassworks'), after('side:climb', 'smugglersChimney')],
      { npcs: ['fennick'], items: ['firestriker'], clues: ['ropeSales', 'climbersWord'] },
    ),
    city(
      'hangingCathedral', 'the Hanging Cathedral', ['hanging cathedral', 'cathedral'],
      [
        open('brassworks'),
        open('pipeLoft'),
        after('side:council', 'councilSteps'),
        // Either way of settling Ilven opens the summit.
        after('ilven:down', 'rimGate'),
        after('ilven:climbing', 'rimGate'),
      ],
      { npcs: ['orsa'], items: ['councilWrit'], clues: ['markedRoll', 'trialRecord'] },
    ),

    // --- The Cracked Shaft --------------------------------------------------
    room('crackedShaft', 'shaftLip', 'the Broken Cage', ['broken cage', 'cage'], [open('liftAlcove'), open('shaftRun')], {
      items: ['feltShoes'],
      clues: ['cutCable'],
    }),
    room('crackedShaft', 'shaftRun', 'the Counterweight Run', ['counterweight run', 'run'], [open('shaftLip'), open('shaftFoot')], {
      enemies: ['cinderRat'],
      items: ['hookBar'],
      clues: ['pinnedWeight'],
    }),
    room('crackedShaft', 'shaftFoot', 'the Shaft Foot', ['shaft foot', 'bottom of the shaft'], [open('shaftRun')], {
      clues: ['oldFalls'],
    }),

    // --- The Dead Furnace ---------------------------------------------------
    room('deadFurnace', 'furnaceMouth', 'the Cold Hearth', ['cold hearth', 'hearth'], [open('brassworks'), open('bellowsHall')], {
      enemies: ['cinderRat'],
      clues: ['dampedFlue'],
    }),
    room('deadFurnace', 'bellowsHall', 'the Bellows Hall', ['bellows hall', 'bellows'], [open('furnaceMouth'), open('pilotChamber')], {
      enemies: ['slagHound'],
      items: ['airFlask'],
      clues: ['slitLeather'],
    }),
    room('deadFurnace', 'pilotChamber', 'the Pilot Chamber', ['pilot chamber', 'pilot flame'], [open('bellowsHall')], {
      difficulty: 'hard',
      items: ['burnBalm'],
      clues: ['markedHandprints'],
    }),

    // --- The Choir Vents ----------------------------------------------------
    room('choirVents', 'pipeLoft', 'the Pipe Loft', ['pipe loft', 'loft'], [open('hangingCathedral'), open('reedRoom')], {
      difficulty: 'hard',
      enemies: ['sootWight'],
      clues: ['ventRoll'],
    }),
    room('choirVents', 'reedRoom', 'the Reed Room', ['reed room', 'reeds'], [open('pipeLoft'), open('freshCut')], {
      difficulty: 'hard',
      enemies: ['glassAdder'],
      items: ['coldKey'],
      clues: ['singingDead'],
    }),
    room('choirVents', 'freshCut', 'the Fresh Cut', ['fresh cut', 'fissure'], [open('reedRoom')], {
      difficulty: 'hard',
      items: ['cutCord'],
      clues: ['handCut', 'riggerKnots'],
    }),

    // --- The Ashen Stair: two ways up, one for each side --------------------
    room('ashenStair', 'councilSteps', 'the Penitent Steps', ['penitent steps', 'council steps'], [open('hangingCathedral'), open('windingHall')], {
      difficulty: 'hard',
      enemies: ['choirHusk'],
      items: ['burnBalm'],
      clues: ['penitentNames'],
    }),
    room('ashenStair', 'smugglersChimney', "the Smugglers' Chimney", ["smugglers' chimney", 'chimney'], [open('sootMarket'), open('windingHall')], {
      difficulty: 'hard',
      enemies: ['glassAdder'],
      items: ['burnBalm'],
      clues: ['climbCache'],
    }),
    room(
      'ashenStair', 'windingHall', 'the Winding Hall', ['winding hall', 'winding'],
      [open('engineLoft'), after('side:council', 'councilSteps'), after('side:climb', 'smugglersChimney')],
      { difficulty: 'extreme', enemies: ['ashenWarden'], clues: ['ilvenKnots'] },
    ),
    room('ashenStair', 'engineLoft', 'the Waking Engine', ['waking engine', 'engine loft', 'engine'], [open('windingHall')], {
      difficulty: 'hard',
      npcs: ['ilven'],
      npcWhen: { ilven: { requires: null, unless: ['ilven:down', 'ilven:climbing'] } },
      clues: ['ilvenPlan'],
    }),

    // --- The Mouth ----------------------------------------------------------
    room('theMouth', 'rimGate', 'the Rim Gate', ['rim gate', 'rim'], [open('hangingCathedral'), open('glassField')], {
      difficulty: 'extreme',
      enemies: ['ashenWarden'],
      items: ['airFlask'],
      clues: ['sealedOrder'],
    }),
    room('theMouth', 'glassField', 'the Glass Field', ['glass field'], [open('rimGate'), open('sleepersEye')], {
      difficulty: 'extreme',
      enemies: ['crownfire'],
      clues: ['markedSleep'],
    }),
    room('theMouth', 'sleepersEye', "the Sleeper's Eye", ["sleeper's eye", 'eye', 'caldera'], [open('glassField')], {
      difficulty: 'hard',
      clues: ['cityDream'],
    }),
  ].map((location) => [location.id, location]),
)

export const doors: Record<string, DoorDef> = {
  crackedShaft: { id: 'crackedShaft', name: 'the Cracked Shaft', aliases: ['cracked shaft'], tide: 16 },
  deadFurnace: { id: 'deadFurnace', name: 'the Dead Furnace', aliases: ['dead furnace'], tide: 14 },
  choirVents: { id: 'choirVents', name: 'the Choir Vents', aliases: ['choir vents'], tide: 14 },
  ashenStair: { id: 'ashenStair', name: 'the Ashen Stair', aliases: ['ashen stair'], tide: 12 },
  theMouth: { id: 'theMouth', name: 'the Mouth', aliases: ['mouth'], tide: 14 },
}

// A clue reads on from "you learn that". Together they build one chain: the
// cable was cut, the Council counts the marked, the fissures are cut by hand,
// the knots are Ilven's, the marked keep the god asleep, and the god dreams the city.
const clue = (id: string, text: string): [string, ClueDef] => [id, { id, text }]

export const clues: Record<string, ClueDef> = Object.fromEntries([
  clue('frayedEnd', 'the loose end of the lift rope here is sheared straight across, and a worn rope never parts like that'),
  clue('chalkTally', 'riggers chalk every ride on this wall, and your brother’s last ride up has no stroke for coming back'),
  clue('unsownNames', 'some of the marked have a named row in the ash with nothing sown in it'),
  clue('warmFurrows', 'the ground here has grown warmer every month since the lifts began to fail'),
  clue('markedCandles', 'the shrine burns a candle for each marked soul, and many have stood for years without guttering'),
  clue('shrineCount', 'a priest comes each season to count the marked and write down where they live'),
  clue('coldForges', 'the upper forges went cold the week the first fissure opened'),
  clue('liftOrders', 'the Council ordered the Guild to stop mending the lifts that marked climbers use'),
  clue('ropeSales', 'someone has been buying rigging cord by the bale and stone wedges by the crate, and paying in lift scrip'),
  clue('climbersWord', 'the Long Climb speaks of one rigger who does their cutting and takes no pay'),
  clue('markedRoll', 'the Council has counted every marked climber for years and has been sending them up to the vents'),
  clue('trialRecord', 'heretics tried here for waking talk are not burned but sent to work beside the marked'),
  clue('cutCable', 'the lift cable was sawn most of the way through and left to give way on its own'),
  clue('pinnedWeight', 'the counterweight was pinned so that the cage would drop when loaded'),
  clue('oldFalls', 'others have fallen here and walked away, and each of them left the print of a marked hand'),
  clue('dampedFlue', 'the furnace did not die by itself: its flue was shut from above by order of the Council'),
  clue('slitLeather', 'the bellows were slit with a rigger’s hooked blade'),
  clue('markedHandprints', 'only marked hands have ever lit this flame, and each lighting cost them years'),
  clue('ventRoll', 'the pipes are scratched with names from the Council’s count: people sent here to tend them and never fetched back'),
  clue('singingDead', 'the marked who tend the vents sing without pause, and the mountain stays quiet while they do'),
  clue('handCut', 'the fissure was cut by hand, wedge after wedge, and not torn by the mountain'),
  clue('riggerKnots', 'the lines left in the cut are tied off with a lift rigger’s knots'),
  clue('penitentNames', 'the climbers on the Council’s list walked these steps and none is recorded as coming back down'),
  clue('climbCache', 'the cache here holds drawings of where to cut next, made by someone who knows lifts'),
  clue('ilvenKnots', 'the knots tied off here are Ilven’s, with the double turn he never could stop adding'),
  clue('ilvenPlan', 'Ilven means to open the last fissure so that no one else is ever marked and spent'),
  clue('sealedOrder', 'the Council has always known that it is the marked who keep the god asleep'),
  clue('markedSleep', 'every marked life is drawn down into the glass, and that is what holds the god under'),
  clue('cityDream', 'the god is dreaming the city, and whether it sleeps or wakes, someone must pay'),
])
