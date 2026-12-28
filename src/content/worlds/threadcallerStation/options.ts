// The choices written for particular places of Threadcaller Station (design
// section 12.3): the job at the Muster Board, the two decisions, the three
// endings, and the gambits that can kill. Decisions stay on offer from their
// beat onward; the endings belong to the last beat and need three different
// archetypes to show together.

import type { Archetype, AuthoredOption, Intent } from '../../../sim/types.ts'

type Spec = Pick<Intent, 'action'> & Partial<Omit<Intent, 'item'>>

function option(
  id: string,
  locationId: string,
  archetype: Archetype,
  spec: Spec,
  label: string,
  patch: Partial<Pick<AuthoredOption, 'beat' | 'damage' | 'setsFlag' | 'excludes' | 'ending'>>,
): AuthoredOption {
  const intent: Intent = { target: null, item: null, ...spec }
  return { id, locationId, archetype, intent, label, beat: null, damage: null, setsFlag: null, ending: null, ...patch }
}

const SIDES = ['side:office', 'side:habitats']
const ANSEL = ['ansel:relieved', 'ansel:answering']

/** A gambit carries its own damage on top of the enemy's. */
const gambit = (id: string, locationId: string, target: string, label: string): AuthoredOption =>
  option(id, locationId, 'gambit', { action: 'attack', target }, label, { damage: { min: 60, max: 90 } })

export const options: AuthoredOption[] = [
  // Beat 2: the job that opens the inner doors. It cannot fail and stays until taken.
  option('strikeName', 'musterBoard', 'strategic', { action: 'go', target: 'bunkRows' },
    'Strike your old name off the board', { beat: 'theRoll', setsFlag: 'name:struck' }),

  // Beat 4: a side.
  option('sideOffice', 'listeningPost', 'diplomatic', { action: 'talk', target: 'sabel', manner: 'persuade' },
    'Give Sabel Quist your word', { beat: 'theSides', setsFlag: 'side:office', excludes: SIDES }),
  option('sideHabitats', 'salvageCamp', 'diplomatic', { action: 'talk', target: 'kit', manner: 'persuade' },
    'Give the Free Habitats your word through Kit Osei', { beat: 'theSides', setsFlag: 'side:habitats', excludes: SIDES }),

  // Beat 5: the one who answers.
  option('relieve', 'answeringRoom', 'gambit', { action: 'improvise', approach: 'finesse' },
    'Slip the headset off Ansel and take them down', { beat: 'theAnswerer', setsFlag: 'ansel:relieved', excludes: ANSEL }),
  option('letAnswer', 'answeringRoom', 'diplomatic', { action: 'talk', target: 'ansel', manner: 'persuade' },
    'Tell Ansel to go on answering', { beat: 'theAnswerer', setsFlag: 'ansel:answering', excludes: ANSEL }),

  // Beat 6: the three endings. Each is always possible where it is offered.
  option('hangUp', 'openLine', 'cautious', { action: 'rest' },
    'Sit with the line until it goes quiet', { beat: 'theLine', ending: 'silent' }),
  option('leaveOpen', 'openLine', 'exploratory', { action: 'go', target: 'quietSpan' },
    'Walk back and leave the line open', { beat: 'theLine', ending: 'open' }),
  option('goAcross', 'openLine', 'gambit', { action: 'improvise', approach: 'cunning' },
    'Step into the line and answer in person', { beat: 'theLine', ending: 'across' }),

  gambit('mothGambit', 'bunkRows', 'staticMoth', 'Walk into the static moths swinging'),
  gambit('walkerGambit', 'sortingFloor', 'cargoWalker', 'Climb the cargo walker while it moves'),
  gambit('suitGambit', 'officeStair', 'hollowSuit', 'Tackle the hollow suit down the stair'),
  gambit('humGambit', 'quietSpan', 'overhum', 'Run straight through the Overhum'),
]
