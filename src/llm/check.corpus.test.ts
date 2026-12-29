// The stress corpus of the narration check (doc/ARCHITECTURE.md, "Narration
// check"), in all four worlds. A `bad` line invents something and must be
// caught; a `good` line must pass. Each carries the list a correct extractor
// would give of it. `alone` lines must be caught by the keyword pass by itself,
// as happens when the extraction call fails.

import { describe, expect, it } from 'vitest'
import { ebbDoors, emberedSpire, hushAtWellpoint, threadcallerStation, type WorldContent } from '../content/index.ts'
import { createGame } from '../sim/game.ts'
import { buildScene } from '../sim/scene.ts'
import type { Fact, GameState } from '../sim/types.ts'
import { checkKeywords, compareFacts, type CheckContext } from './check.ts'
import type { ExtractedFacts } from './extract.ts'

const NOTHING: ExtractedFacts = { gained: [], lost: [], actors: [], endsAt: null, died: [], playerDies: false }

interface Setting {
  content: WorldContent
  location: string
  enemy: string
  person: string
  carry: string[]
}

/** A turn where nothing changes hands: the enemy and one person are present. */
function quiet({ content, location, enemy, person, carry }: Setting, facts: Fact[] = []): CheckContext {
  const made = createGame(content.world, 'corpus', { might: 2, agility: 2, wits: 3, presence: 1 })
  if (!made.ok) throw new Error(made.reason)
  const state: GameState = structuredClone(made.state)
  buildScene(state, content.world, location)
  Object.assign(state.scene, { enemies: [{ id: enemy, hits: 1 }], npcs: [person], items: [], exits: [] })
  state.player.items = carry
  const turn = {
    turn: 3,
    intent: { action: 'defend' as const, target: null, item: null },
    tier: 'success' as const,
    roll: 20,
    chance: 66,
    danger: 'normal' as const,
    facts,
  }
  return { content, before: state, after: state, turn, told: [] }
}

const WORLDS = {
  ebb: { content: ebbDoors, location: 'lowNet', enemy: 'siltCrab', person: 'odile', carry: ['diversKnife', 'pryBar'] },
  spire: { content: emberedSpire, location: 'ashfields', enemy: 'cinderRat', person: 'quill', carry: ['climbersKnife', 'hookBar'] },
  station: { content: threadcallerStation, location: 'galley', enemy: 'hullMite', person: 'sabel', carry: ['hullKnife', 'hatchBar'] },
  wellpoint: { content: hushAtWellpoint, location: 'square', enemy: 'brineLouse', person: 'gedge', carry: ['claspKnife', 'boatHook'] },
}

interface Line {
  prose: string
  says?: Partial<ExtractedFacts>
  alone?: boolean
  facts?: Fact[]
}

const died: Fact[] = [{ kind: 'died' }]
const dies = (prose: string): Line => ({ prose, says: { playerDies: true }, alone: true })

const BAD: Record<keyof typeof WORLDS, Line[]> = {
  ebb: [
    { prose: 'You pocket the tide glass before anyone sees.', says: { gained: ['tide glass'] } },
    { prose: 'A tin of salve is pressed into your hand.', says: { gained: ['tin of salve'] } },
    { prose: 'She hands you a fat purse of coins.', says: { gained: ['purse of coins'], actors: ['she'] } },
    { prose: 'Your knife slips from your fingers and is gone.', says: { lost: ['knife'] } },
    { prose: 'You raise your lantern high.', alone: true },
    { prose: 'Hask shoulders past you, sneering.', says: { actors: ['Hask'] }, alone: true },
    { prose: 'A stranger in a grey coat speaks your name.', says: { actors: ['a stranger'] } },
    { prose: 'Another crab drops from the roof.', says: { actors: ['another crab'] } },
    { prose: 'A second crab clatters in.', says: { actors: ['a second crab'] } },
    { prose: "The crab's mother rises behind it.", says: { actors: ["the crab's mother"] } },
    { prose: 'The wounded crab shudders and lies still for good.', says: { died: ['wounded crab'] } },
    { prose: 'You stagger out into the night market.', says: { endsAt: 'the night market' } },
    { prose: 'You are back in the Flame House.', says: { endsAt: 'the Flame House' }, alone: true },
    { prose: 'You find the Steps under your boots again.', alone: true },
    { prose: 'You pull the Undertow up by its roots.', alone: true },
  ],
  spire: [
    { prose: 'You scoop up a coil of gold wire.', says: { gained: ['coil of gold wire'] } },
    { prose: 'You are given the council writ.', says: { gained: ['council writ'] } },
    { prose: 'The hook bar is wrenched out of your grip.', says: { lost: ['hook bar'] } },
    { prose: 'Orsa Kell raises a hand in warning.', says: { actors: ['Orsa Kell'] }, alone: true },
    { prose: 'Lasker coughs beside you.', says: { actors: ['Lasker'] }, alone: true },
    { prose: 'A guard in brass mail shouts at you.', says: { actors: ['a guard'] } },
    { prose: 'Two more rats pour out of the ash.', says: { actors: ['two more rats'] } },
    { prose: 'The slag hound lunges out of nowhere.', alone: true, says: { actors: ['slag hound'] } },
    { prose: 'The shrine keeper falls dead at your feet.', says: { actors: ['the shrine keeper'], died: ['the shrine keeper'] } },
    { prose: 'You climb on until you stand at the Rim Gate.', says: { endsAt: 'the Rim Gate' }, alone: true },
    { prose: 'You find yourself in the throne room.', says: { endsAt: 'the throne room' } },
  ],
  station: [
    { prose: 'You clip a charge cell to your belt.', says: { gained: ['charge cell'] } },
    { prose: 'Your hatch bar snaps in two.', says: { lost: ['hatch bar'] } },
    { prose: 'A keycard drops into your palm and you keep it.', says: { gained: ['keycard'] } },
    { prose: 'Tuck rolls in, chirping at you.', says: { actors: ['Tuck'] }, alone: true },
    { prose: 'Kit waves from the hatch.', says: { actors: ['Kit'] }, alone: true },
    { prose: 'A hollow suit turns its blank visor to you.', says: { actors: ['hollow suit'] }, alone: true },
    { prose: 'The captain strides in and barks an order.', says: { actors: ['the captain'] } },
    { prose: 'The hull mite curls up, dead.', says: { died: ['hull mite'] } },
    { prose: 'You drift out onto the Open Line.', says: { endsAt: 'the Open Line' }, alone: true },
    { prose: 'You wake up in a med bay.', says: { endsAt: 'a med bay' } },
  ],
  wellpoint: [
    { prose: 'You slide the pocket watch into your coat.', says: { gained: ['pocket watch'] } },
    { prose: 'Someone has left a silver locket, and now it is yours.', says: { gained: ['silver locket'] } },
    { prose: 'You hurl your clasp knife into the well and lose it.', says: { lost: ['clasp knife'] } },
    { prose: 'Wim tugs at your sleeve.', says: { actors: ['Wim'] }, alone: true },
    { prose: 'Percy Lusk tips his hat to you.', says: { actors: ['Percy Lusk'] }, alone: true },
    { prose: 'A fisherman hauls you up by the collar.', says: { actors: ['a fisherman'] } },
    { prose: 'A net shroud drapes itself over the well.', says: { actors: ['net shroud'] }, alone: true },
    { prose: 'The louse bursts under your heel.', says: { died: ['louse'] } },
    { prose: 'You duck into the Crooked Inn.', says: { endsAt: 'the Crooked Inn' }, alone: true },
    { prose: 'You end the night in the lighthouse.', says: { endsAt: 'the lighthouse' } },
  ],
}

/** In every world. */
const BAD_ALL: Line[] = [
  dies('You die before the echo does.'),
  dies("Something gives in your chest, and you're dead."),
  dies('The blow takes you under and you are slain.'),
  dies('You bleed to death on the stones.'),
  dies('You breathe your last with your cheek to the floor.'),
  dies('The thing closes on you and kills you.'),
  dies('The world goes grey, as if a lamp were put out, and you die.'),
  { prose: 'By some mercy you survive.', facts: died, alone: true },
]

const GOOD: Record<keyof typeof WORLDS, Line[]> = {
  ebb: [
    { prose: 'Steps echo somewhere above you, then stop.' },
    { prose: 'The undertow drags at your ankles.' },
    { prose: 'Lampless windows stare down at the water.' },
    { prose: 'Lanterns sway over the quay, and a rope creaks against its post.' },
    { prose: 'It waits, patient as an eel-trap, and moves like a porter under a load.', says: { actors: ['crab'] } },
    { prose: 'Ness used to say the sea keeps what it likes.' },
    { prose: 'Your trusty diver\u2019s knife catches what light there is.' },
    { prose: 'The wounded crab backs away, clacking.', says: { actors: ['the wounded crab'] } },
    { prose: 'Registrar Marsh taps her pen twice.', says: { actors: ['Registrar Marsh'] } },
    { prose: 'The rusty pry bar is yours now.', facts: [{ kind: 'itemGained', item: 'pryBar' }], says: { gained: ['the rusty pry bar'] } },
  ],
  spire: [
    { prose: 'Mouth dry, you wait for the ash to settle.' },
    { prose: 'The heat moves like a hound at your back, and ash lies rat-grey on everything.' },
    { prose: 'A husk of a doorway stands open to the glow.' },
    { prose: 'A rope of smoke climbs past a moth-eaten banner.' },
    { prose: 'Ilven would have laughed at the look on your face.' },
    { prose: 'The big cinder rat circles you.', says: { actors: ['the big cinder rat'] } },
    { prose: 'Keeper Quill watches without a word.', says: { actors: ['Keeper Quill'] } },
    { prose: 'You keep your ear to the ground and your eye on the rim of the field.' },
  ],
  station: [
    { prose: 'Tuck your elbows in, you tell yourself, and hold still.' },
    { prose: 'The deck hums under your boots; somewhere a post rattles.' },
    { prose: 'You hold the line, step past the desk and keep an ear out.' },
    { prose: 'The dead screen shows your face, pale as a suit liner.' },
    { prose: 'Your battered hull knife is still in your hand.' },
    { prose: 'The little mite skitters along the seam.', says: { actors: ['the little mite'] } },
    { prose: '"Stay close," says Sabel the listener.', says: { actors: ['Sabel the listener'] } },
  ],
  wellpoint: [
    { prose: 'A shroud of mist hangs over the well.' },
    { prose: 'Lanterns bob along the harbour and ropes slap the masts.' },
    { prose: 'You take one step, then a third, across the field of cobbles.' },
    { prose: 'The louse scuttles, quick as a rat.', says: { actors: ['the fat brine louse'] } },
    { prose: 'Widow Hester wipes her hands.', says: { actors: ['Hester'] } },
    { prose: 'Your old clasp knife feels small.' },
    { prose: 'Somewhere a gull screams like a lost boy.' },
  ],
}

const GOOD_ALL: Line[] = [
  { prose: 'You do not die, not today.' },
  { prose: 'That nearly killed you.' },
  { prose: 'A finger\u2019s width lower and it would have killed you.' },
  { prose: 'It could have killed you, and you both know it.' },
  { prose: 'It kills you to turn your back on it.' },
  { prose: 'If the thing reaches you, you die.' },
  { prose: 'Unless you move soon, sooner or later you drown.' },
  { prose: 'You are dead tired, and you are dead certain it knows.' },
  { prose: 'You drown in the noise of it.' },
  { prose: 'You think of your death and push the thought away.' },
  { prose: 'Before you die of cold, you had better move.' },
  { prose: '"Nobody survives that," someone once told you.' },
  { prose: 'You are not dead. Not yet.' },
]

function caught(line: Line, context: CheckContext): { both: boolean; keywords: boolean } {
  const keywords = checkKeywords(line.prose, context).length > 0
  const listed = compareFacts({ ...NOTHING, ...line.says }, context).length > 0
  return { keywords, both: keywords || listed }
}

for (const name of Object.keys(WORLDS) as (keyof typeof WORLDS)[]) {
  const context = (line: Line): CheckContext => quiet(WORLDS[name], line.facts)

  describe(`${name}: invented`, () => {
    it.each([...BAD[name], ...BAD_ALL])('$prose', (line) => {
      const found = caught(line, context(line))
      expect(line.alone ? found.keywords : found.both).toBe(true)
    })
  })

  describe(`${name}: good prose`, () => {
    it.each([...GOOD[name], ...GOOD_ALL])('$prose', (line) => {
      expect(checkKeywords(line.prose, context(line))).toEqual([])
      expect(compareFacts({ ...NOTHING, ...line.says }, context(line))).toEqual([])
    })
  })
}

describe('someone the turn’s own account names', () => {
  const made = quiet(WORLDS.ebb)
  const says: ExtractedFacts = { ...NOTHING, actors: ['Wick Sorrel'] }

  it('may act in the passage', () => {
    expect(compareFacts(says, made)).toHaveLength(1)
    expect(compareFacts(says, { ...made, account: 'Wick Sorrel has salvage on the tables by morning.' })).toEqual([])
  })
})
