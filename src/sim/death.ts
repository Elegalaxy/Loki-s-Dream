// Death, resurrection and cheating death (design sections 6 and 10). Dying costs
// half the ordinary items, which stay where you fell. Surviving a lethal action
// may pay a reward, a catastrophic one always does, at most once per stay.

import { DROP_DIVISOR, LETHAL_REWARD_PERCENT, RESURRECT_HP, SCARRED_TURNS } from './constants.ts'
import { addStatus } from './effects.ts'
import { rewardedFlag } from './place.ts'
import { nextInt } from './rng.ts'
import type { Danger, Fact, GameState, WorldDef } from './types.ts'

export function die(draft: GameState, world: WorldDef): Fact[] {
  const facts: Fact[] = [{ kind: 'died' }]
  const items = draft.player.items
  const ordinary = items.map((_, index) => index).filter((index) => !world.items[items[index]].story)
  const picked: number[] = []
  for (let left = Math.floor(ordinary.length / DROP_DIVISOR); left > 0; left -= 1) {
    picked.push(...ordinary.splice(nextInt(draft.rng.loot, 0, ordinary.length - 1), 1))
  }
  const dropped = items.filter((_, index) => picked.includes(index))
  draft.player.items = items.filter((_, index) => !picked.includes(index))
  for (const item of dropped) facts.push({ kind: 'itemLost', item })
  if (dropped.length > 0) draft.dropped.push({ locationId: draft.scene.locationId, items: dropped })

  draft.player.hp = RESURRECT_HP
  draft.player.status = []
  draft.dive = null
  draft.scene.locationId = world.respawnLocationId
  facts.push({ kind: 'returned', at: world.respawnLocationId })
  facts.push(...addStatus(draft, 'scarred', SCARRED_TURNS))
  return facts
}

/** Call only for an action the player lived through. `danger` is the computed odds. */
export function surviveReward(draft: GameState, world: WorldDef, danger: Danger): Fact[] {
  if (danger !== 'lethal' && danger !== 'catastrophic') return []
  const flag = rewardedFlag(draft.scene.locationId)
  const paid =
    !draft.flags[flag] &&
    (danger === 'catastrophic' || nextInt(draft.rng.loot, 1, 100) <= LETHAL_REWARD_PERCENT)
  const table = danger === 'catastrophic' ? world.survivalRewards.mythic : world.survivalRewards.modest
  if (!paid || table.length === 0) return [{ kind: 'cheatedDeath', reward: null }]

  // Something new if the table still has it.
  const fresh = table.filter((item) => !draft.player.items.includes(item))
  const pool = fresh.length > 0 ? fresh : table
  const reward = pool[nextInt(draft.rng.loot, 0, pool.length - 1)]
  draft.flags[flag] = 1
  draft.player.items.push(reward)
  return [
    { kind: 'cheatedDeath', reward },
    { kind: 'itemGained', item: reward },
  ]
}
