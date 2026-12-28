// The choices written for particular places of The Embered Spire (design section
// 12.2): the furnace job, the two decisions, the three endings, and the gambits
// that can kill. Decisions stay on offer from their beat onward; the endings
// belong to the last beat and need three different archetypes to show together.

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

const SIDES = ['side:council', 'side:climb']
const ILVEN = ['ilven:down', 'ilven:climbing']

/** A gambit carries its own damage on top of the enemy's. */
const gambit = (id: string, locationId: string, target: string, label: string): AuthoredOption =>
  option(id, locationId, 'gambit', { action: 'attack', target }, label, { damage: { min: 60, max: 90 } })

export const options: AuthoredOption[] = [
  // Beat 2: the job that opens the way up. It cannot fail and stays until taken.
  option('relight', 'pilotChamber', 'strategic', { action: 'go', target: 'bellowsHall' },
    'Light the pilot with your marked hand and haul the bellows into motion', { beat: 'theClaim', setsFlag: 'pass:earned' }),

  // Beat 4: a side.
  option('sideCouncil', 'hangingCathedral', 'diplomatic', { action: 'talk', target: 'orsa', manner: 'persuade' },
    'Give Orsa Kell your word', { beat: 'theTrial', setsFlag: 'side:council', excludes: SIDES }),
  option('sideClimb', 'sootMarket', 'diplomatic', { action: 'talk', target: 'fennick', manner: 'persuade' },
    'Give the Long Climb your word through Fennick Moll', { beat: 'theTrial', setsFlag: 'side:climb', excludes: SIDES }),

  // Beat 5: your brother.
  option('bringDown', 'engineLoft', 'gambit', { action: 'improvise', approach: 'finesse' },
    'Swing across the ropes and bring Ilven down', { beat: 'theBrother', setsFlag: 'ilven:down', excludes: ILVEN }),
  option('letClimb', 'engineLoft', 'diplomatic', { action: 'talk', target: 'ilven', manner: 'persuade' },
    'Tell Ilven you will not stop his climb', { beat: 'theBrother', setsFlag: 'ilven:climbing', excludes: ILVEN }),

  // Beat 6: the three endings. Each is always possible where it is offered.
  option('lull', 'sleepersEye', 'cautious', { action: 'rest' },
    'Lie down by the eye and sing it back to sleep', { beat: 'theSleeper', ending: 'asleep' }),
  option('wake', 'sleepersEye', 'exploratory', { action: 'go', target: 'glassField' },
    'Walk back and leave the god to wake', { beat: 'theSleeper', ending: 'awake' }),
  option('dream', 'sleepersEye', 'gambit', { action: 'improvise', approach: 'cunning' },
    'Step into the dream and take hold of it', { beat: 'theSleeper', ending: 'dreamer' }),

  gambit('houndGambit', 'bellowsHall', 'slagHound', 'Meet the slag hound head on across the bellows'),
  gambit('wightGambit', 'pipeLoft', 'sootWight', 'Run the length of a pipe at the soot wight'),
  gambit('huskGambit', 'councilSteps', 'choirHusk', 'Close with the choir husk inside its own note'),
  gambit('crownfireGambit', 'glassField', 'crownfire', 'Charge straight through the heart of the Crownfire'),
]
