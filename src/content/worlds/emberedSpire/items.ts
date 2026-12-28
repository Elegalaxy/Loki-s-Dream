// Gear, story pieces and rewards of The Embered Spire, and its six skills. Story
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
  item('climbersKnife', "climber's knife", ['knife', 'blade'], ['attack']),
  item('hookBar', 'hook bar', ['bar', 'gaff'], ['take']),
  item('airFlask', 'air flask', ['flask', 'bladder'], [], { heal: 0, tide: 2 }),
  item('firestriker', 'firestriker', ['striker', 'flint'], ['investigate']),
  item('burnBalm', 'burn balm', ['balm', 'tin of balm'], [], { heal: 30, tide: 0 }),
  item('ropeLadder', 'rope ladder', ['ladder'], ['flee']),
  item('feltShoes', 'felt shoes', ['shoes', 'felts'], ['sneak']),
  item('councilWrit', 'council writ', ['writ'], ['talk']),
  item('guildToken', 'guild token', ['token', 'brass token'], ['talk']),
  item('ilvensHook', "Ilven's hook", ['hook', 'lift hook'], [], null, true),
  item('coldKey', 'cold key', ['key', 'black key'], [], null, true),
  item('cutCord', 'cut cord', ['cord', 'knotted cord'], [], null, true),
  item('vyrrglass', 'Vyrrglass', ['shard'], ['investigate', 'flee', 'sneak']),
  item('quietBell', 'Quiet Bell', ['bell', 'handbell'], ['attack', 'talk', 'defend']),
])

export const startItems = ['climbersKnife', 'ilvensHook']

/** Paid for surviving a lethal (modest) or catastrophic (mythic) action. */
export const survivalRewards = {
  modest: ['burnBalm', 'airFlask', 'firestriker'],
  mythic: ['vyrrglass', 'quietBell'],
}

const skill = (id: string, name: string, actions: ActionKind[], duringTide = false): [string, SkillDef] =>
  [id, { id, name, actions, duringTide }]

export const skills: Record<string, SkillDef> = Object.fromEntries([
  skill('forgeArm', 'Forge Arm', ['attack']),
  skill('ashWalk', 'Ash Walk', ['sneak']),
  skill('tierTongue', 'Tier Tongue', ['talk']),
  skill('cinderSight', 'Cinder Sight', ['investigate']),
  skill('sureHands', 'Sure Hands', ['take', 'use_item']),
  skill('slowBreath', 'Slow Breath', ['flee'], true),
])
