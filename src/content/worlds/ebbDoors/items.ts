// Gear, story pieces and rewards (plan section 2.6), and the six skills. Story
// items never drop on death. A carried item adds its bonus to the listed actions.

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
  item('diversKnife', "diver's knife", ['knife', 'blade'], ['attack']),
  item('pryBar', 'pry bar', ['bar', 'crowbar'], ['take']),
  item('tideGlass', 'tide glass', ['hourglass'], [], { heal: 0, tide: 2 }),
  item('lampOil', 'lamp oil', ['oil', 'flask of oil'], ['investigate']),
  item('salve', 'salve', ['ointment', 'tin of salve'], [], { heal: 30, tide: 0 }),
  item('rope', 'rope', ['line', 'coil of rope'], ['flee']),
  item('chalkMap', 'chalk map', ['map'], ['sneak']),
  item('officeSeal', 'office seal', ['seal'], ['talk']),
  item('smugglerToken', "smuggler's token", ['token', 'tin token'], ['talk']),
  item('lantern', 'lantern', ['my lantern', 'your lantern'], [], null, true),
  item('snuffedWick', 'snuffed wick', ['wick stub', 'burnt string'], [], null, true),
  item('harbourKey', 'harbour key', ['key', 'iron key'], [], null, true),
  item('stormGlass', 'Storm Glass', ['storm lens'], ['investigate', 'flee', 'sneak']),
  item('drownedBell', 'Drowned Bell', ['bell', 'handbell'], ['attack', 'talk', 'defend']),
])

export const startItems = ['diversKnife', 'lantern']

/** Paid for surviving a lethal (modest) or catastrophic (mythic) action. */
export const survivalRewards = {
  modest: ['salve', 'tideGlass', 'lampOil'],
  mythic: ['stormGlass', 'drownedBell'],
}

const skill = (id: string, name: string, actions: ActionKind[], duringTide = false): [string, SkillDef] =>
  [id, { id, name, actions, duringTide }]

export const skills: Record<string, SkillDef> = Object.fromEntries([
  skill('bladeDrill', 'Blade Drill', ['attack']),
  skill('softStep', 'Soft Step', ['sneak']),
  skill('harbourTongue', 'Harbour Tongue', ['talk']),
  skill('keenEye', 'Keen Eye', ['investigate']),
  skill('quickHands', 'Quick Hands', ['take', 'use_item']),
  skill('coldLungs', 'Cold Lungs', ['flee'], true),
])
