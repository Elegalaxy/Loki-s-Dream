// The choices written for particular places of The Hush at Wellpoint (design
// section 12.4): the job in the Brine Cellar, the two decisions, the three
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

const SIDES = ['side:council', 'side:brethren']
const SLIP = ['slip:hers', 'slip:yours']

/** A gambit carries its own damage on top of the enemy's. */
const gambit = (id: string, locationId: string, target: string, label: string): AuthoredOption =>
  option(id, locationId, 'gambit', { action: 'attack', target }, label, { damage: { min: 60, max: 90 } })

export const options: AuthoredOption[] = [
  // Beat 2: the job that opens Greypool Well. It cannot fail and stays until taken.
  option('carryBasket', 'brineCellar', 'strategic', { action: 'go', target: 'smokeLoft' },
    'Shoulder the Council’s basket', { beat: 'theWelcome', setsFlag: 'basket:carried' }),

  // Beat 4: a side.
  option('sideCouncil', 'postOffice', 'diplomatic', { action: 'talk', target: 'crole', manner: 'persuade' },
    'Give Obed Crole your word', { beat: 'theSides', setsFlag: 'side:council', excludes: SIDES }),
  option('sideBrethren', 'chapel', 'diplomatic', { action: 'talk', target: 'stott', manner: 'persuade' },
    'Give the Sober Brethren your word through Amery Stott', { beat: 'theSides', setsFlag: 'side:brethren', excludes: SIDES }),

  // Beat 5: whose name stays on the slip.
  option('hersSlip', 'tallyRoom', 'gambit', { action: 'improvise', approach: 'cunning' },
    'Swap your slip for one with Nan’s name on it', { beat: 'theHand', setsFlag: 'slip:hers', excludes: SLIP }),
  option('yoursSlip', 'tallyRoom', 'diplomatic', { action: 'talk', target: 'nan', manner: 'persuade' },
    'Tell Nan your name can stay on the slip', { beat: 'theHand', setsFlag: 'slip:yours', excludes: SLIP }),

  // Beat 6: the three endings. Each is always possible where it is offered.
  option('keepMute', 'deepEar', 'cautious', { action: 'rest' },
    'Shut your mouth and give it nothing', { beat: 'theEar', ending: 'mute' }),
  option('climbBack', 'deepEar', 'exploratory', { action: 'go', target: 'wrackField' },
    'Climb back up with it still listening', { beat: 'theEar', ending: 'kept' }),
  option('tellAll', 'deepEar', 'gambit', { action: 'improvise', approach: 'social' },
    'Say every name in the tally at once', { beat: 'theEar', ending: 'told' }),

  gambit('hagfishGambit', 'smokeLoft', 'hagfishKnot', 'Plunge your arm into the hagfish knot'),
  gambit('crawlerGambit', 'ironRungs', 'wrackCrawler', 'Drop off the rungs onto the wrack crawler'),
  gambit('waderGambit', 'pumpShaft', 'paleWader', 'Grapple the pale wader over the drop'),
  gambit('mutterGambit', 'wrackField', 'oldMutter', 'Charge across the weed at Old Mutter'),
]
