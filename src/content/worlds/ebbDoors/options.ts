// The choices written for particular places (design sections 6 and 12.1): the
// debt job, the two decisions, the three endings, and the gambits that can kill. Decisions
// stay on offer from their beat onward; the endings belong to the last beat and
// need three different archetypes to show together.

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

const SIDES = ['side:registrar', 'side:smuggler']
const NESS = ['ness:rescued', 'ness:left']

/** A gambit carries its own damage on top of the enemy's (plan section 2.5). */
const gambit = (id: string, locationId: string, target: string, label: string): AuthoredOption =>
  option(id, locationId, 'gambit', { action: 'attack', target }, label, { damage: { min: 60, max: 90 } })

export const options: AuthoredOption[] = [
  // Beat 2: the job that opens the Wrongway Door. It cannot fail and stays until taken.
  option('workDebt', 'tollStrong', 'strategic', { action: 'go', target: 'tollGallery' },
    'Haul the office’s chests out and work off the debt', { beat: 'theDebt', setsFlag: 'debt:worked' }),

  // Beat 4: a side, chosen in the city.
  option('sideRegistrar', 'licensingHall', 'diplomatic', { action: 'talk', target: 'odile', manner: 'persuade' },
    'Give Odile Marsh your word and your evidence', { beat: 'theSides', setsFlag: 'side:registrar', excludes: SIDES }),
  option('sideSmuggler', 'snuffersRow', 'diplomatic', { action: 'talk', target: 'wick', manner: 'persuade' },
    'Throw in with Wick Sorrel', { beat: 'theSides', setsFlag: 'side:smuggler', excludes: SIDES }),

  // Beat 5: the lantern below.
  option('rescueNess', 'lampHollow', 'gambit', { action: 'improvise', approach: 'finesse' },
    'Cut Ness free and share your flame with her', { beat: 'theLantern', setsFlag: 'ness:rescued', excludes: NESS }),
  option('leaveNess', 'lampHollow', 'cautious', { action: 'go', target: 'lampChoir' },
    'Leave her lantern burning and climb back', { beat: 'theLantern', setsFlag: 'ness:left', excludes: NESS }),

  // Beat 6: the three endings. Each is always possible where it is offered.
  option('closeDoor', 'farSide', 'cautious', { action: 'rest' },
    'Shut the door from this side and stay', { beat: 'deepestDoor', ending: 'closed' }),
  option('openDoor', 'farSide', 'exploratory', { action: 'go', target: 'lastNave' },
    'Swim home and leave the door open', { beat: 'deepestDoor', ending: 'open' }),
  option('claimDoor', 'farSide', 'gambit', { action: 'improvise', approach: 'force' },
    'Set your hand on the frame and claim it', { beat: 'deepestDoor', ending: 'claimed' }),

  gambit('porterGambit', 'tollGallery', 'drownedPorter', 'Dive between the porter’s arms for its throat'),
  gambit('eelGambit', 'wrongPorch', 'mirrorEel', 'Seize the mirror eel through its own reflection'),
  gambit('wraithGambit', 'lampStairs', 'bellWraith', 'Leap the stairwell onto the bell wraith'),
  gambit('undertowGambit', 'lastNave', 'undertow', 'Swim straight down the throat of the Undertow'),
]
