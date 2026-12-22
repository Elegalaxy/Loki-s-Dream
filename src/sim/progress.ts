// Experience, levels and ranks (design section 5). Experience comes from beats
// and from successful checks, more for riskier ones. Stat points and skills are
// earned at set levels and taken with their own commands, which cost no turn.

import {
  LEVEL_CAP,
  NO_CHANCE_ACTIONS,
  SKILL_PICK_LEVELS,
  STAT_MAX,
  STAT_POINT_LEVELS,
  XP_CHECK,
  XP_ONCE_ACTIONS,
  XP_PER_LEVEL,
} from './constants.ts'
import { succeeded } from './effects.ts'
import { STATS, type ActionKind, type Danger, type Fact, type GameState, type Intent, type Stat, type Tier, type WorldDef } from './types.ts'

/** `action` is what the check carried out; null is an improvisation with no goal. */
export function checkXp(action: ActionKind | null, tier: Tier, danger: Danger): number {
  if (action === null || NO_CHANCE_ACTIONS.includes(action) || !succeeded(tier)) return 0
  return XP_CHECK[danger]
}

/** Experience for a turn's check, marking a repeatable one so that it pays only once. */
export function awardCheckXp(draft: GameState, as: Intent | null, from: string, tier: Tier, danger: Danger): Fact[] {
  const amount = checkXp(as?.action ?? null, tier, danger)
  if (as === null || amount === 0 || !XP_ONCE_ACTIONS.includes(as.action)) return awardXp(draft, amount)
  const flag = `xp:${as.action}:${as.target ?? from}`
  if (draft.flags[flag]) return []
  draft.flags[flag] = 1
  return awardXp(draft, amount)
}

export function awardXp(draft: GameState, amount: number): Fact[] {
  if (amount <= 0) return []
  draft.player.xp += amount
  const facts: Fact[] = [{ kind: 'xp', amount }]
  const reached = Math.min(LEVEL_CAP, 1 + Math.floor(draft.player.xp / XP_PER_LEVEL))
  while (draft.player.level < reached) {
    const level = (draft.player.level += 1)
    if (STAT_POINT_LEVELS.includes(level)) draft.player.points += 1
    if (SKILL_PICK_LEVELS.includes(level)) draft.player.skillPicks += 1
    facts.push({ kind: 'levelUp', level })
  }
  return facts
}

export function rankFor(world: WorldDef, level: number): string {
  let name = ''
  for (const rank of world.ranks) if (level >= rank.fromLevel) name = rank.name
  return name
}

/** Why the point cannot be spent, or null. The stat is untrusted. */
export function spendPointProblem(state: GameState, stat: unknown): string | null {
  if (!(STATS as readonly unknown[]).includes(stat)) return 'there is no such stat'
  if (state.player.points < 1) return 'you have no point to spend'
  return state.player.stats[stat as Stat] < STAT_MAX ? null : 'that stat is as high as it goes'
}

/** Why the skill cannot be learned, or null. The id is untrusted. */
export function learnSkillProblem(state: GameState, world: WorldDef, skill: unknown): string | null {
  if (typeof skill !== 'string' || !Object.hasOwn(world.skills, skill)) return 'there is no such skill'
  if (state.player.skills.includes(skill)) return 'you already know that'
  return state.player.skillPicks > 0 ? null : 'you cannot learn a skill yet'
}
