// The harness command line: --runs N, --bot name|all, --seed text, --world id,
// --trace.
// Arguments are untrusted text, so a bad one is an error message, not a crash.

import { drafts, ebbDoors, worlds, type WorldContent } from '../content/index.ts'
import { BOT_NAMES, type BotName } from './bots.ts'

export interface Args {
  runs: number
  bots: BotName[]
  seed: string
  /** Finished or not. */
  world: WorldContent
  trace: boolean
}

export type Parsed = { ok: true; args: Args } | { ok: false; reason: string }

export const MAX_RUNS = 10_000

export function parseArgs(argv: string[]): Parsed {
  const args: Args = { runs: 100, bots: [...BOT_NAMES], seed: 'harness', world: ebbDoors, trace: false }
  for (let i = 0; i < argv.length; i += 1) {
    const flag = argv[i]
    if (flag === '--trace') {
      args.trace = true
      continue
    }
    const value = argv[(i += 1)]
    if (value === undefined) return { ok: false, reason: `${flag} needs a value` }
    if (flag === '--runs') {
      const runs = Number(value)
      if (!Number.isInteger(runs) || runs < 1 || runs > MAX_RUNS) {
        return { ok: false, reason: `--runs must be a whole number from 1 to ${MAX_RUNS}` }
      }
      args.runs = runs
    } else if (flag === '--bot') {
      const name = BOT_NAMES.find((bot) => bot === value)
      if (value !== 'all' && !name) return { ok: false, reason: `--bot must be all or one of ${BOT_NAMES.join(', ')}` }
      args.bots = name ? [name] : [...BOT_NAMES]
    } else if (flag === '--seed') {
      if (value === '') return { ok: false, reason: '--seed must not be empty' }
      args.seed = value
    } else if (flag === '--world') {
      const all = [...worlds, ...drafts]
      const content = all.find((entry) => entry.world.id === value)
      if (!content) return { ok: false, reason: `--world must be one of ${all.map((entry) => entry.world.id).join(', ')}` }
      args.world = content
    } else {
      return { ok: false, reason: `unknown argument ${flag}` }
    }
  }
  return { ok: true, args }
}
