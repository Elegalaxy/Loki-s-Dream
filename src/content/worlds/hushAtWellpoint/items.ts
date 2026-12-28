// Gear, story pieces and rewards of The Hush at Wellpoint, and its six skills.
// Story items never drop on death. A carried item adds its bonus to the listed
// actions.

import type { ActionKind, ItemDef, SkillDef } from '../../../sim/types.ts'

function item(
  id: string,
  name: string,
  aliases: string[],
  bonus: ActionKind[],
  use: ItemDef['use'] = null,
  story = false,
): [string, ItemDef] {
  return [id, { id, name, aliases, story, bonus, use }]
}

export const items: Record<string, ItemDef> = Object.fromEntries([
  item('claspKnife', 'clasp knife', ['knife', 'blade'], ['attack']),
  item('boatHook', 'boat hook', ['hook'], ['take']),
  item('waxPlugs', 'wax plugs', ['plugs', 'wax'], [], { heal: 0, tide: 2 }),
  item('hurricaneLamp', 'hurricane lamp', ['lamp'], ['investigate']),
  item('bitterTonic', 'bitter tonic', ['tonic'], [], { heal: 30, tide: 0 }),
  item('pocketWatch', 'pocket watch', ['watch'], ['flee']),
  item('sackWraps', 'sacking wraps', ['wraps'], ['sneak']),
  item('blueRibbon', 'blue ribbon', ['ribbon'], ['talk']),
  item('blackArmband', 'black armband', ['armband'], ['talk']),
  item('sealedLetter', 'sealed letter', ['letter'], [], null, true),
  item('nameSlip', 'name slip', ['slip'], [], null, true),
  item('smallShoe', 'small shoe', ['shoe'], [], null, true),
  item('hagstone', 'Hagstone', ['holed stone'], ['investigate', 'flee', 'sneak']),
  item('sailorsCaul', "Sailor's Caul", ['caul'], ['attack', 'talk', 'defend']),
])

export const startItems = ['claspKnife', 'sealedLetter']

/** Paid for surviving a lethal (modest) or catastrophic (mythic) action. */
export const survivalRewards = {
  modest: ['bitterTonic', 'waxPlugs', 'hurricaneLamp'],
  mythic: ['hagstone', 'sailorsCaul'],
}

const skill = (id: string, name: string, actions: ActionKind[], duringTide = false): [string, SkillDef] =>
  [id, { id, name, actions, duringTide }]

export const skills: Record<string, SkillDef> = Object.fromEntries([
  skill('netArm', 'Net Arm', ['attack']),
  skill('barefootWay', 'Barefoot Way', ['sneak']),
  skill('plainTalk', 'Plain Talk', ['talk']),
  skill('longLook', 'Long Look', ['investigate']),
  skill('deftHands', 'Deft Hands', ['take', 'use_item']),
  skill('shutMouth', 'Shut Mouth', ['flee'], true),
])
