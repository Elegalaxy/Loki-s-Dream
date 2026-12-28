// Gear, story pieces and rewards of Threadcaller Station, and its six skills.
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
  item('hullKnife', 'hull knife', ['knife', 'blade'], ['attack']),
  item('hatchBar', 'hatch bar', ['bar'], ['take']),
  item('chargeCell', 'charge cell', ['cell'], [], { heal: 0, tide: 2 }),
  item('inspectionLamp', 'inspection lamp', ['lamp'], ['investigate']),
  item('heatGel', 'heat gel', ['gel', 'tin of gel'], [], { heal: 30, tide: 0 }),
  item('safetyTether', 'safety tether', ['tether'], ['flee']),
  item('gripSoles', 'grip soles', ['soles'], ['sneak']),
  item('officePass', 'office pass', ['pass'], ['talk']),
  item('ringChit', 'ring chit', ['chit'], ['talk']),
  item('dutyTag', 'duty tag', ['tag'], [], null, true),
  item('blankSpool', 'blank spool', ['spool'], [], null, true),
  item('unsentReply', 'unsent reply', ['reply'], [], null, true),
  item('farglass', 'Farglass', ['glass', 'spyglass'], ['investigate', 'flee', 'sneak']),
  item('answeringFork', 'Answering Fork', ['fork', 'tuning fork'], ['attack', 'talk', 'defend']),
])

export const startItems = ['hullKnife', 'dutyTag']

/** Paid for surviving a lethal (modest) or catastrophic (mythic) action. */
export const survivalRewards = {
  modest: ['heatGel', 'chargeCell', 'inspectionLamp'],
  mythic: ['farglass', 'answeringFork'],
}

const skill = (id: string, name: string, actions: ActionKind[], duringTide = false): [string, SkillDef] =>
  [id, { id, name, actions, duringTide }]

export const skills: Record<string, SkillDef> = Object.fromEntries([
  skill('wrenchArm', 'Wrench Arm', ['attack']),
  skill('deadQuiet', 'Dead Quiet', ['sneak']),
  skill('openChannel', 'Open Channel', ['talk']),
  skill('signalEye', 'Signal Eye', ['investigate']),
  skill('steadyHands', 'Steady Hands', ['take', 'use_item']),
  skill('coldReserve', 'Cold Reserve', ['flee'], true),
])
