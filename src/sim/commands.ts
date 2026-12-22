// The one way into the rules: applyCommand(state, world, command).
// Commands are untrusted. A bad one returns a reason and the same state, and
// nothing is drawn. A good one is applied to a single clone of the state.

import { assess } from './assess.ts'
import { advanceBeat } from './beats.ts'
import { rollCheck } from './checks.ts'
import { NO_CHANCE_ACTIONS, SCRAPE_DAMAGE_MAX, SCRAPE_DAMAGE_MIN } from './constants.ts'
import { hazardStrike } from './combat.ts'
import { die, surviveReward } from './death.ts'
import { harm, succeeded, tickStatus, type ActionRule } from './effects.ts'
import { complicate } from './improvise.ts'
import { planAction } from './plan.ts'
import { awardCheckXp, learnSkillProblem, spendPointProblem } from './progress.ts'
import { buildScene, optionId } from './scene.ts'
import { alarmFlag, rewardedFlag } from './place.ts'
import { nextInt } from './rng.ts'
import { spendTide } from './tide.ts'
import {
  ACTION_KINDS,
  APPROACHES,
  GOALS,
  MANNERS,
  type AuthoredOption,
  type CommandResult,
  type Fact,
  type GameState,
  type Intent,
  type Stat,
  type Tier,
  type TurnResult,
  type WorldDef,
} from './types.ts'

export interface Applied {
  state: GameState
  result: CommandResult
}

const isObject = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null
const isName = (value: unknown): value is string | null => value === null || typeof value === 'string'
const isOneOf = <T extends string>(list: readonly T[], value: unknown): value is T =>
  (list as readonly unknown[]).includes(value)

/** A copy holding only the known fields, or null when any of them is malformed. */
function readIntent(raw: unknown): Intent | null {
  if (!isObject(raw)) return null
  const { action, target, item, manner, approach, goal, needs } = raw
  if (!isOneOf(ACTION_KINDS, action) || !isName(target) || !isName(item)) return null
  const intent: Intent = { action, target, item }
  if (manner !== undefined) {
    if (!isOneOf(MANNERS, manner)) return null
    intent.manner = manner
  }
  if (approach !== undefined) {
    if (!isOneOf(APPROACHES, approach)) return null
    intent.approach = approach
  }
  if (goal !== undefined) {
    if (!isOneOf(GOALS, goal)) return null
    intent.goal = goal
  }
  if (needs !== undefined) {
    if (!Array.isArray(needs) || !needs.every((need) => typeof need === 'string')) return null
    intent.needs = [...(needs as string[])]
  }
  return intent
}

/** A written choice's decision and ending, when it comes off. */
function tellStory(draft: GameState, authored: AuthoredOption, tier: Tier): Fact[] {
  if (!succeeded(tier) && !NO_CHANCE_ACTIONS.includes(authored.intent.action)) return []
  const facts: Fact[] = []
  if (authored.setsFlag !== null) {
    draft.flags[authored.setsFlag] = 1
    facts.push({ kind: 'decided', flag: authored.setsFlag })
  }
  if (authored.ending !== null) {
    draft.ending = authored.ending
    draft.phase = 'ended'
    facts.push({ kind: 'ending', id: authored.ending })
  }
  return facts
}

/** Taking a stat point or a skill. */
function levelChoice(state: GameState, world: WorldDef, command: Record<string, unknown>): Applied {
  const stat = command.type === 'spendPoint'
  const problem = stat ? spendPointProblem(state, command.stat) : learnSkillProblem(state, world, command.skill)
  if (problem !== null) return { state, result: { ok: false, reason: problem } }
  const draft = structuredClone(state)
  if (stat) {
    draft.player.stats[command.stat as Stat] += 1
    draft.player.points -= 1
  } else {
    draft.player.skills.push(command.skill as string)
    draft.player.skillPicks -= 1
  }
  // The odds changed, so the choices are built again.
  buildScene(draft, world, draft.scene.locationId)
  return { state: draft, result: { ok: true, turn: null } }
}

/** The action's effects, then the tide, then death, or else the scrape and any complication. */
function playOut(
  draft: GameState,
  world: WorldDef,
  intent: Intent,
  as: Intent | null,
  rule: ActionRule,
  tier: Tier,
  authored: AuthoredOption | null,
): { facts: Fact[]; died: boolean } {
  const facts = tickStatus(draft)
  facts.push(...rule.apply(draft, world, as ?? intent, tier))
  if (authored?.damage) facts.push(...hazardStrike(draft, authored.damage, tier))
  if (draft.player.hp > 0) facts.push(...spendTide(draft, world, as?.action ?? intent.action))
  if (draft.player.hp <= 0) {
    facts.push(...die(draft, world))
    return { facts, died: true }
  }
  if (rule.scrapes && tier === 'critFailure') {
    // A scrape comes after the tide and never takes the last HP, so it cannot change the death odds.
    const rolled = nextInt(draft.rng.damage, SCRAPE_DAMAGE_MIN, SCRAPE_DAMAGE_MAX)
    facts.push(...harm(draft, Math.min(rolled, draft.player.hp - 1)))
  }
  if (intent.action === 'improvise' && (tier === 'failure' || tier === 'critFailure')) {
    facts.push(...complicate(draft, world, intent))
  }
  return { facts, died: false }
}

export function applyCommand(state: GameState, world: WorldDef, command: unknown): Applied {
  const refuse = (reason: string): Applied => ({ state, result: { ok: false, reason } })

  if (state.phase !== 'play') return refuse('the story has ended')
  if (!isObject(command)) return refuse('not a command')
  if (command.type === 'spendPoint' || command.type === 'learnSkill') return levelChoice(state, world, command)

  let raw: unknown
  let authored: AuthoredOption | null = null
  if (command.type === 'choose') {
    const option = state.scene.options.find((offered) => offered.id === command.optionId)
    if (!option) return refuse('that choice is not on offer')
    raw = option.intent
    authored = world.options.find((written) => optionId(written) === option.id) ?? null
  } else if (command.type === 'intent') {
    raw = command.intent
  } else {
    return refuse('that is not a command')
  }

  const intent = readIntent(raw)
  if (intent === null) return refuse('malformed action')
  // An impossible action is answered with the reason. It costs no turn and draws nothing.
  const impossible = (reason: string): Applied => {
    const turn: TurnResult = { turn: state.turn, intent, tier: null, roll: null, chance: null, danger: 'normal', facts: [{ kind: 'impossible', reason }] }
    return { state, result: { ok: true, turn } }
  }
  const plan = planAction(state, world, intent)
  if (!plan.ok) return plan.impossible ? impossible(plan.reason) : refuse(plan.reason)
  const { rule, as } = plan

  const { chance, danger, label } = assess(state, world, intent, rule, as ?? intent, authored?.damage ?? null)
  const deadly = label === 'lethal' || label === 'catastrophic'
  // The player has not seen the label of free text yet, so ask before rolling.
  if (command.type === 'intent' && command.confirmed !== true && deadly) {
    return { state, result: { ok: false, reason: 'that could kill you', needsConfirm: { chance, danger: label } } }
  }

  const draft = structuredClone(state)
  const here = draft.scene.locationId
  const { roll, tier } = rollCheck(draft.rng.check, chance)
  // An alarm is spent by the check it made harder.
  delete draft.flags[alarmFlag(here)]

  const { facts, died } = playOut(draft, world, intent, as, rule, tier, authored)
  if (draft.scene.locationId !== here) delete draft.flags[rewardedFlag(here)]
  if (!died) {
    facts.push(...surviveReward(draft, world, danger))
    if (authored) facts.push(...tellStory(draft, authored, tier))
    // Defend has no target of its own, so it is counted by the place it was done in.
    facts.push(...awardCheckXp(draft, as?.action === 'defend' ? { ...as, target: null } : as, here, tier, danger))
  }
  if (draft.phase === 'play') facts.push(...advanceBeat(draft, world))
  draft.turn += 1
  const turn: TurnResult = { turn: draft.turn, intent, tier, roll, chance, danger: label, facts }
  draft.log.push(turn)
  buildScene(draft, world, draft.scene.locationId)
  return { state: draft, result: { ok: true, turn } }
}
