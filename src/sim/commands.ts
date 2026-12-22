// The one way into the rules: applyCommand(state, world, command).
// Commands are untrusted. A bad one returns a reason and the same state, and
// nothing is drawn. A good one is applied to a single clone of the state.

import { ACTION_RULES } from './actions.ts'
import { chanceFor, rollCheck } from './checks.ts'
import { dangerFor, NO_HAZARD } from './danger.ts'
import { alarmFlag, buildScene } from './game.ts'
import {
  ACTION_KINDS,
  APPROACHES,
  GOALS,
  MANNERS,
  type CommandResult,
  type GameState,
  type Intent,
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

export function applyCommand(state: GameState, world: WorldDef, command: unknown): Applied {
  const refuse = (reason: string): Applied => ({ state, result: { ok: false, reason } })

  if (state.phase !== 'play') return refuse('the story has ended')
  if (!isObject(command)) return refuse('not a command')

  let raw: unknown
  if (command.type === 'choose') {
    raw = state.scene.options.find((option) => option.id === command.optionId)?.intent
    if (raw === undefined) return refuse('that choice is not on offer')
  } else if (command.type === 'intent') {
    raw = command.intent
  } else {
    return refuse('that command is not available yet')
  }

  const intent = readIntent(raw)
  if (intent === null) return refuse('malformed action')
  const rule = ACTION_RULES[intent.action]
  if (!rule) return refuse('that action is not available yet')
  const problem = rule.problem(state, world, intent)
  if (problem !== null) return refuse(problem)

  const draft = structuredClone(state)
  const here = draft.scene.locationId
  const chance = chanceFor(draft, world, intent)
  const danger = dangerFor(draft.player.hp, chance, NO_HAZARD)
  const { roll, tier } = rollCheck(draft.rng.check, chance)
  // An alarm is spent by the check it made harder.
  delete draft.flags[alarmFlag(here)]

  const facts = rule.apply(draft, world, intent, tier)
  draft.turn += 1
  const turn: TurnResult = { turn: draft.turn, intent, tier, roll, chance, danger, facts }
  draft.log.push(turn)
  draft.scene = buildScene(draft, world, draft.scene.locationId)
  return { state: draft, result: { ok: true, turn } }
}
