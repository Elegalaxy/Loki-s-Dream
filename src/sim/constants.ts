// Rule numbers (design sections 5, 9 and 10; plan section 2.5). All provisional.

import type { ActionKind, Approach, Danger, Difficulty, Goal, Stat, Tier } from './types.ts'

// Design section 5: stats and HP.
export const STAT_BASE = 1
export const STAT_START_POINTS = 4
export const STAT_START_MAX = 3
export const HP_START = 100
export const HP_MAX = 100

// Design section 9: the check. Chance = base + per stat point + bonuses + difficulty, clamped.
export const CHANCE_BASE = 50
export const CHANCE_PER_STAT = 8
export const CHANCE_SKILL_BONUS = 10
export const CHANCE_ITEM_BONUS = 10
export const CHANCE_MIN = 5
export const CHANCE_MAX = 95

/** Easiest to hardest, so moving one step harder is moving one place along. */
export const DIFFICULTY_STEPS: readonly Difficulty[] = ['easy', 'normal', 'hard', 'extreme', 'beyond']
export const DIFFICULTY_MODIFIERS: Record<Difficulty, number> = {
  easy: 15,
  normal: 0,
  hard: -15,
  extreme: -30,
  beyond: -45,
}

/** A roll up to this far above the chance is a partial success. */
export const PARTIAL_BAND = 15
/** The critical success band is the chance divided by this. */
export const CRIT_SUCCESS_DIVISOR = 10
/** The critical failure band is the miss chance divided by this, and at least the minimum. */
export const CRIT_FAILURE_DIVISOR = 10
export const CRIT_FAILURE_MIN = 2

/** Design section 8: the stat and base difficulty of each action. Improvise takes its stat from the approach. */
export const ACTION_CHECKS: Record<ActionKind, { stat: Stat; difficulty: Difficulty }> = {
  attack: { stat: 'might', difficulty: 'normal' },
  defend: { stat: 'agility', difficulty: 'normal' },
  flee: { stat: 'agility', difficulty: 'normal' },
  sneak: { stat: 'agility', difficulty: 'normal' },
  talk: { stat: 'presence', difficulty: 'normal' },
  investigate: { stat: 'wits', difficulty: 'normal' },
  use_item: { stat: 'wits', difficulty: 'easy' },
  take: { stat: 'agility', difficulty: 'easy' },
  go: { stat: 'agility', difficulty: 'easy' },
  rest: { stat: 'wits', difficulty: 'easy' },
  improvise: { stat: 'wits', difficulty: 'normal' },
}

/** Design section 7: the stat an improvised action uses. */
export const APPROACH_STAT: Record<Approach, Stat> = {
  force: 'might',
  finesse: 'agility',
  cunning: 'wits',
  social: 'presence',
}

/** Design sections 7 and 10: what a status adds to every check. */
export const STATUS_CHECK_MODIFIERS: Record<string, number> = {
  scarred: -10,
  braced: 10,
}

// Design section 6: enemy damage and danger tiers.
export const ENEMY_DAMAGE_MIN_PER_THREAT = 5
export const ENEMY_DAMAGE_MAX_PER_THREAT = 10
/** Percent of the rolled damage taken at each outcome. */
export const ENEMY_DAMAGE_PERCENT = { partial: 50, failure: 100, critFailure: 150 } as const

/** Chance of dying this turn at or above which a choice is lethal, and catastrophic. */
export const LETHAL_DEATH_CHANCE = 0.05
export const CATASTROPHIC_DEATH_CHANCE = 0.4
/** Worst-case damage that makes a choice risky. */
export const RISKY_DAMAGE = 25

// Design section 9: what non-combat outcomes cost and give.
/** A critical failure outside combat hurts this much. It never takes the last HP. */
export const SCRAPE_DAMAGE_MIN = 3
export const SCRAPE_DAMAGE_MAX = 8
/** Rest heals this much at every tier; a poor roll draws attention instead. */
export const REST_HEAL = { city: 25, dive: 15 } as const
export const TALK_ATTITUDE = { critSuccess: 2, success: 1, partial: 0, failure: -1, critFailure: -2 } as const
export const ATTITUDE_MIN = -3
export const ATTITUDE_MAX = 3
export const INVESTIGATE_CLUES = { critSuccess: 2, success: 2, partial: 1, failure: 0, critFailure: 0 } as const
/** Percent of an item's effect that a partial success gets. */
export const USE_ITEM_PARTIAL_PERCENT = 50

// Design section 8: combat.
/** Hits an attack deals at each outcome. */
export const ATTACK_HITS = { critSuccess: 2, success: 1, partial: 1, failure: 0, critFailure: 0 } as const
/** Percent of the usual enemy damage taken while defending. */
export const DEFEND_DAMAGE_PERCENT = 50
export const BRACED_TURNS = 1
/** A sneak past enemies that fails is struck: percent of the usual damage, as for a failed flee. */
export const SNEAK_DAMAGE_PERCENT = 100
/** Tiers at which a sneak is not struck, though a flee would be. */
export const SNEAK_SPARED_TIERS: readonly Tier[] = ['partial']

// Design section 12: the tide clock.
export const TIDE_COST = 1
export const TIDE_REST_COST = 2
/** Damage on the first action out of time; each later one deals this much more. */
export const TIDE_DAMAGE_STEP = 10

// Design section 10: death and resurrection.
export const RESURRECT_HP = 50
/** One in this many ordinary items is dropped, rounded down. */
export const DROP_DIVISOR = 2
export const SCARRED_TURNS = 5

// Design section 6: surviving a lethal action pays this percent of the time.
export const LETHAL_REWARD_PERCENT = 50

// Design section 7: the normal action whose effects each improvised goal uses.
export const GOAL_ACTION: Record<Goal, ActionKind> = {
  harm: 'attack',
  evade: 'flee',
  pass: 'sneak',
  learn: 'investigate',
  sway: 'talk',
  obtain: 'take',
  protect: 'defend',
}

// Design section 6: how many choices a turn offers, fewer when things are tense.
export const CHOICES_MAX_QUIET = 5
export const CHOICES_MAX_TENSE = 4
/** These always succeed; the roll only decides what else happens, so no chance is shown. */
export const NO_CHANCE_ACTIONS: readonly ActionKind[] = ['go', 'rest']

// Design section 5: experience and levels.
export const XP_BEAT = 60
export const XP_CHECK: Record<Danger, number> = { normal: 5, risky: 12, lethal: 30, catastrophic: 30 }
/** These can be repeated for ever, so each pays once per target (per place for defend). */
export const XP_ONCE_ACTIONS: readonly ActionKind[] = ['talk', 'sneak', 'defend', 'flee']
export const XP_PER_LEVEL = 100
export const LEVEL_CAP = 10
export const STAT_POINT_LEVELS: readonly number[] = [2, 4, 6, 8, 10]
export const SKILL_PICK_LEVELS: readonly number[] = [3, 5, 7, 9]
export const STAT_MAX = 5

// Design section 11: after this many turns in the city, the next beat comes to you.
export const BEAT_FALLBACK_TURNS = 10

// Design section 13.2: the fact summary of what has happened.
export const SUMMARY_MAX_WORDS = 300

// Plan section 2.5: the longest free text a player can send.
export const FREE_TEXT_MAX = 300

/** Stands for a named thing that no world entry matches, so no scene can hold it (design section 7). */
export const ABSENT_ID = '?'
