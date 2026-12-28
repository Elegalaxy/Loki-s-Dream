// Plays seeded games with the bots and adds up what happened (plan Step 10).
// The same bot and seed always give the same run. A run is stuck when the game
// stops taking commands, and unfinished when it reaches the turn limit.

import { ebbDoors } from '../content/index.ts'
import { assess } from '../sim/assess.ts'
import { applyCommand } from '../sim/commands.ts'
import { succeeded } from '../sim/effects.ts'
import { createGame } from '../sim/game.ts'
import { stateHash } from '../sim/hash.ts'
import { planAction } from '../sim/plan.ts'
import { createRng, nextInt } from '../sim/rng.ts'
import { optionId } from '../sim/scene.ts'
import { STATS, type Archetype, type GameState, type Stat, type TurnResult, type WorldDef } from '../sim/types.ts'
import { createMemory, decide, storyGoal, type BotContext, type BotName } from './bots.ts'

export const TURN_LIMIT = 300
/** Commands in a row that pass no turn before the run counts as stuck. */
const STUCK_AFTER = 200

export interface RunResult {
  bot: BotName
  seed: string
  hash: string
  turns: number
  deaths: number
  level: number
  ending: string | null
  stuck: boolean
  /** Counts keyed by group and name, e.g. 'danger:lethal'. Summed over a batch. */
  counts: Record<string, number>
}

/** A legal stat spend picked from the seed. */
function startStats(seed: string): Record<Stat, number> {
  const rng = createRng(`stats:${seed}`).scene
  const stats: Record<Stat, number> = { might: 1, agility: 1, wits: 1, presence: 1 }
  for (let left = 4; left > 0; ) {
    const stat = STATS[nextInt(rng, 0, STATS.length - 1)]
    if (stats[stat] < 3) {
      stats[stat] += 1
      left -= 1
    }
  }
  return stats
}

export function playRun(
  bot: BotName,
  seed: string,
  onTurn?: (choice: string | null, turn: TurnResult, state: GameState) => void,
  world: WorldDef = ebbDoors.world,
): RunResult {
  const made = createGame(world, seed, startStats(seed))
  if (!made.ok) throw new Error(made.reason)
  let state = made.state
  const rng = createRng(`bot:${bot}:${seed}`).scene
  const memory = createMemory(world, rng)
  const counts: Record<string, number> = {}
  const count = (key: string, by = 1): void => {
    counts[key] = (counts[key] ?? 0) + by
  }
  const doors = new Set<string>()
  const rewardsAt = new Map<string, number>()
  let deaths = 0
  let idle = 0

  while (state.phase === 'play' && state.turn < TURN_LIMIT && idle < STUCK_AFTER) {
    const ctx: BotContext = { state, world, rng, memory }
    const command = decide(bot, ctx) as { type: string; optionId?: string; intent?: unknown }
    const option = command.type === 'choose' ? state.scene.options.find((o) => o.id === command.optionId) : undefined
    const written = option ? world.options.find((w) => optionId(w) === option.id) : undefined
    const intent = option?.intent ?? (command.intent as TurnResult['intent'] | undefined)
    const plan = intent ? planAction(state, world, intent) : null
    const odds =
      intent && plan?.ok ? assess(state, world, intent, plan.rule, plan.as ?? intent, written?.damage ?? null) : null

    const applied = applyCommand(state, world, command)
    if (!applied.result.ok) {
      // A choice the scene offered must always be accepted.
      if (option) throw new Error(`${bot} ${seed}: ${option.id} refused, ${applied.result.reason}`)
      count('refused')
      idle += 1
      continue
    }
    const { turn } = applied.result
    if (turn === null || turn.tier === null) {
      if (turn) count('impossible')
      state = applied.state
      idle += 1
      continue
    }
    idle = 0

    const before = state
    const goal = storyGoal(ctx)
    // Whether the exit a player would want next was among the choices.
    if (goal !== null && turn.intent.target !== null && before.scene.exits.includes(turn.intent.target)) {
      count('exit:wanted')
      if (option) count('exit:offered')
    }
    for (const offered of before.scene.options) count(`offered:${offered.archetype}`)
    if (option) count(`chosen:${option.archetype as Archetype}`)
    state = applied.state
    onTurn?.(option?.label ?? null, turn, state)

    count(`action:${turn.intent.action}`)
    count(`danger:${turn.danger}`)
    if (turn.intent.action !== 'go' && turn.intent.action !== 'rest') {
      count(`chance:${String(Math.floor(turn.chance! / 20) * 20).padStart(2, '0')}`)
      // Whether improvising pays better than the listed kinds of action (plan section 7).
      const kind = turn.intent.action === 'improvise' ? 'improvise' : 'listed'
      count(`check:${kind}`)
      if (succeeded(turn.tier)) count(`check-ok:${kind}`)
    }
    const died = turn.facts.some((fact) => fact.kind === 'died')
    if (died) deaths += 1
    if (odds && (odds.danger === 'lethal' || odds.danger === 'catastrophic')) {
      count('lethal:actions')
      count('lethal:expected', odds.dying)
      if (died) count('lethal:died')
    } else if (died) {
      count('death:not-labelled-lethal')
    }
    if (before.scene.enemies.length > 0) {
      count('fight:turns')
      if (['talk', 'investigate', 'take', 'use_item'].includes(turn.intent.action)) count('fight:unstruck')
    }
    for (const fact of turn.facts) {
      if (fact.kind === 'xp') count(`xp:${turn.facts.some((f) => f.kind === 'beat') ? 'beat-turn' : turn.intent.action}`, fact.amount)
      if (fact.kind === 'cheatedDeath' && fact.reward !== null) {
        count(`reward:${world.survivalRewards.mythic.includes(fact.reward) ? 'mythic' : 'modest'}`)
        const at = before.scene.locationId
        rewardsAt.set(at, (rewardsAt.get(at) ?? 0) + 1)
      }
    }
    if (written?.ending) {
      count(`ending-try:${written.ending}`)
      if (state.ending === null) count(`ending-fail:${written.ending}`)
    }
    const door = world.locations[state.scene.locationId].doorId
    if (door !== null) doors.add(door)
  }

  for (const door of doors) count(`door:${door}`)
  count('doors:seen', doors.size)
  count('reward:repeat-place', [...rewardsAt.values()].reduce((sum, n) => sum + n - 1, 0))
  return {
    bot,
    seed,
    hash: stateHash(state),
    turns: state.turn,
    deaths,
    level: state.player.level,
    ending: state.ending,
    stuck: idle >= STUCK_AFTER,
    counts,
  }
}

export interface Report {
  bot: BotName
  runs: number
  turns: { mean: number; min: number; max: number }
  deaths: number
  level: number
  endings: Record<string, number>
  stuck: number
  unfinished: number
  counts: Record<string, number>
}

export function summarise(bot: BotName, results: RunResult[]): Report {
  const mean = (of: (r: RunResult) => number): number => results.reduce((sum, r) => sum + of(r), 0) / results.length
  const counts: Record<string, number> = {}
  const endings: Record<string, number> = {}
  for (const result of results) {
    for (const [key, value] of Object.entries(result.counts)) counts[key] = (counts[key] ?? 0) + value
    if (result.ending !== null) endings[result.ending] = (endings[result.ending] ?? 0) + 1
  }
  return {
    bot,
    runs: results.length,
    turns: {
      mean: mean((r) => r.turns),
      min: Math.min(...results.map((r) => r.turns)),
      max: Math.max(...results.map((r) => r.turns)),
    },
    deaths: mean((r) => r.deaths),
    level: mean((r) => r.level),
    endings,
    stuck: results.filter((r) => r.stuck).length,
    unfinished: results.filter((r) => !r.stuck && r.ending === null).length,
    counts,
  }
}

export function runBatch(bot: BotName, runs: number, seed: string, world: WorldDef = ebbDoors.world): Report {
  return summarise(bot, Array.from({ length: runs }, (_, i) => playRun(bot, `${seed}-${i}`, undefined, world)))
}

export function formatReport(report: Report, world: WorldDef = ebbDoors.world): string {
  const { counts, runs } = report
  const group = (prefix: string, per = 1): string =>
    Object.keys(counts)
      .filter((key) => key.startsWith(`${prefix}:`))
      .sort()
      .map((key) => `${key.slice(prefix.length + 1)} ${(counts[key] / per).toFixed(per === 1 ? 0 : 2)}`)
      .join(', ') || 'none'
  const of = (key: string): number => counts[key] ?? 0
  const percent = (part: number, whole: number): string => (whole === 0 ? '-' : `${((100 * part) / whole).toFixed(2)}%`)
  return [
    `== ${report.bot} (${runs} runs)`,
    `turns      mean ${report.turns.mean.toFixed(1)}, min ${report.turns.min}, max ${report.turns.max}`,
    `deaths     ${report.deaths.toFixed(2)} a run`,
    `level      ${report.level.toFixed(2)} at the end`,
    `endings    ${Object.entries(report.endings).sort().map(([id, n]) => `${id} ${n}`).join(', ') || 'none'}`,
    `stuck      ${report.stuck}, unfinished at ${TURN_LIMIT} turns ${report.unfinished}`,
    `chance     ${group('chance')} (turns by band, from the number shown)`,
    `danger     ${group('danger')}`,
    `offered    ${group('offered')}`,
    `chosen     ${group('chosen')}`,
    `actions/run ${group('action', runs)}`,
    `rewards    ${group('reward')}`,
    `lethal     ${of('lethal:actions')} actions, died ${percent(of('lethal:died'), of('lethal:actions'))}, computed ${percent(of('lethal:expected'), of('lethal:actions'))}; other deaths ${of('death:not-labelled-lethal')}`,
    `fights     ${of('fight:turns')} turns, ${of('fight:unstruck')} with no enemy strike`,
    `xp/run     ${group('xp', runs)}`,
    `doors/run  ${(of('doors:seen') / runs).toFixed(2)} of ${Object.keys(world.doors).length}; runs entering each: ${group('door')}`,
    `exits      wanted exit was a choice ${percent(of('exit:offered'), of('exit:wanted'))} of ${of('exit:wanted')} moves`,
    `endings    tried ${group('ending-try')}; failed ${group('ending-fail')}`,
    `success    listed ${percent(of('check-ok:listed'), of('check:listed'))}, improvise ${percent(of('check-ok:improvise'), of('check:improvise'))}`,
    `refused    ${of('refused')}, impossible ${of('impossible')}`,
  ].join('\n')
}
