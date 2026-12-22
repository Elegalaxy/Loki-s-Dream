// Helpers shared by the sim tests.

import { chanceFor, tierFor } from './checks.ts'
import { applyCommand } from './commands.ts'
import { TEST_STATS, TEST_WORLD } from './fixtures.ts'
import { createGame } from './game.ts'
import { buildScene } from './scene.ts'
import { createRng, nextInt } from './rng.ts'
import type { Fact, GameState, Intent, Tier, TurnResult, WorldDef } from './types.ts'

export const intent = (action: Intent['action'], patch: Partial<Intent> = {}): Intent => ({
  action,
  target: null,
  item: null,
  ...patch,
})

export function gameAt(at = 'quay', patch: (state: GameState) => void = () => {}, world: WorldDef = TEST_WORLD): GameState {
  const made = createGame(world, 'tests', TEST_STATS)
  if (!made.ok) throw new Error(made.reason)
  patch(made.state)
  buildScene(made.state, world, at)
  return made.state
}

/** Sets the check stream so that the next roll lands on the wanted tier. */
export function force(state: GameState, action: Intent, tier: Tier, world: WorldDef = TEST_WORLD): void {
  const chance = chanceFor(state, world, action)
  for (let i = 0; i < 5000; i += 1) {
    const stream = createRng(`force:${i}`).check
    if (tierFor(nextInt({ ...stream }, 1, 100), chance) === tier) {
      state.rng.check = stream
      return
    }
  }
  throw new Error(`no roll gives ${tier} at chance ${chance}`)
}

/** Forces the tier, applies the intent as confirmed and expects it to be accepted. */
export function act(
  state: GameState,
  action: Intent,
  tier: Tier,
  world: WorldDef = TEST_WORLD,
): { state: GameState; turn: TurnResult; facts: Fact[] } {
  force(state, action, tier, world)
  const applied = applyCommand(state, world, { type: 'intent', intent: action, confirmed: true })
  if (!applied.result.ok) throw new Error(applied.result.reason)
  const { turn } = applied.result
  if (turn === null) throw new Error('no turn passed')
  if (turn.tier !== tier) throw new Error(`expected ${tier}, got ${turn.tier}`)
  return { state: applied.state, turn, facts: turn.facts }
}

export const factKinds = (facts: Fact[]): string[] =>
  facts.map((fact) => (fact.kind === 'complication' ? fact.what : fact.kind))
