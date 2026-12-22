// Display words the screens share.

import type { LlmError } from '../llm/client.ts'
import { nameOf } from '../sim/labels.ts'
import type { Intent, Stat, Tier, TurnResult, WorldDef } from '../sim/types.ts'
import { NO_CHANCE_ACTIONS } from '../sim/constants.ts'

export const capital = (text: string): string => text.charAt(0).toUpperCase() + text.slice(1)

export const called = (world: WorldDef, id: string): string => capital(nameOf(world, id) ?? id)

export const STAT_NAMES: Record<Stat, string> = { might: 'Might', agility: 'Agility', wits: 'Wits', presence: 'Presence' }

const TIER_NAMES: Record<Tier, { icon: string; text: string; tone: Tone }> = {
  critSuccess: { icon: '★', text: 'Critical success', tone: 'good' },
  success: { icon: '✓', text: 'Success', tone: 'good' },
  partial: { icon: '◐', text: 'Partial', tone: 'warn' },
  failure: { icon: '✗', text: 'Failure', tone: 'bad' },
  critFailure: { icon: '✗✗', text: 'Critical failure', tone: 'bad' },
}

export type Tone = 'good' | 'warn' | 'bad'

/** Going and resting cannot fail, so the roll only says how quietly it went. */
export function outcomeOf(turn: TurnResult, intent: Intent = turn.intent): { icon: string; text: string; tone: Tone } {
  if (turn.tier === null) return { icon: '–', text: 'No roll', tone: 'warn' }
  if (!NO_CHANCE_ACTIONS.includes(intent.action)) return TIER_NAMES[turn.tier]
  if (turn.tier === 'critSuccess' || turn.tier === 'success') return { icon: '✓', text: 'Done', tone: 'good' }
  return turn.tier === 'critFailure'
    ? { icon: '✗', text: 'Done, but hurt', tone: 'bad' }
    : { icon: '◐', text: 'Done, but noticed', tone: 'warn' }
}

/** What went wrong with a model call, for the player. */
export const LLM_PROBLEMS: Record<LlmError, string> = {
  auth: 'The key was refused. It may be wrong or expired, or your organization may block calls from a browser.',
  credit: 'The account has no credit left, or a spend limit was reached.',
  rateLimit: 'Claude is busy or the rate limit was reached.',
  network: 'Claude could not be reached.',
  timeout: 'Claude took too long to answer.',
  refusal: 'Claude declined to answer.',
  truncated: 'The answer was cut off.',
  badOutput: 'The answer could not be used.',
}
