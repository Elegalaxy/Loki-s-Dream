// A whole game played through the model layer with the scripted fake: every
// command the careful player types or picks from the general choices goes
// through understand, as a model would answer it, and every turn is narrated.
// The fake narrator writes the template text, so a rejection here would be the
// check refusing a true account.

import { describe, expect, it } from 'vitest'
import { drafts, worlds } from '../content/index.ts'
import { createFakeClient } from '../llm/fake.ts'
import { narrateTurn } from '../llm/narrate.ts'
import { renderTurn } from '../llm/template.ts'
import { understand } from '../llm/understand.ts'
import { applyCommand } from '../sim/commands.ts'
import { createGame } from '../sim/game.ts'
import { createRng } from '../sim/rng.ts'
import type { Command, Intent } from '../sim/types.ts'
import { createMemory, decide, type BotContext } from './bots.ts'

const modelAnswer = (intent: Intent): string =>
  JSON.stringify({ manner: null, approach: null, goal: null, needs: [], ...intent, confidence: 1 })

const ALL = [...worlds, ...drafts].map((content) => [content.world.id, content] as const)

describe.each(ALL)('a game through the fake model in %s', (_, content) => {
  const { world, story } = content

  it('reaches an ending', async () => {
    const made = createGame(world, 'fake-model', { might: 3, agility: 2, wits: 2, presence: 1 })
    if (!made.ok) throw new Error(made.reason)
    let state = made.state
    const rng = createRng('bot:fake').scene
    const memory = createMemory(world, rng)
    let wanted: Intent | null = null
    const client = createFakeClient(() => modelAnswer(wanted!))
    let understood = 0
    const history: string[] = []

    for (let step = 0; step < 400 && state.phase === 'play'; step += 1) {
      const ctx: BotContext = { state, world, rng, memory }
      let command = decide('careful', ctx) as Command
      // Written choices decide the story, so only they stay as choices.
      const option = command.type === 'choose' ? state.scene.options.find((o) => o.id === (command as { optionId: string }).optionId) : undefined
      const typed = command.type === 'intent' ? command.intent : option?.id.startsWith('g:') ? option.intent : null
      if (typed) {
        wanted = typed
        const read = await understand(client, world, state, 'what the player typed')
        expect(read.source, `${JSON.stringify(typed)} was ${read.reason}`).toBe('model')
        expect(read.intent).toMatchObject({ action: typed.action, target: typed.target, item: typed.item })
        understood += 1
        command = { type: 'intent', intent: read.intent, confirmed: true }
      }
      const applied = applyCommand(state, world, command)
      expect(applied.result.ok).toBe(true)
      const before = state
      state = applied.state

      const turn = applied.result.ok ? applied.result.turn : null
      if (turn && turn.tier !== null) {
        const prose = renderTurn({ world, story, flags: state.flags }, turn)
        const died = turn.facts.some((fact) => fact.kind === 'died')
        const list = { gained: [], lost: [], actors: [], endsAt: null, died: [], playerDies: died }
        const narrator = createFakeClient((request) => (request.role === 'narrate' ? prose : JSON.stringify(list)))
        const told = await narrateTurn(narrator, { content, before, after: state, turn, history })
        // An ending is longer than a turn's passage is allowed to be.
        if (state.phase === 'play') expect(told.violations, prose).toEqual([])
        history.push(told.text)
      }
    }

    expect(state.phase).toBe('ended')
    expect(understood).toBeGreaterThan(30)
  }, 30_000)
})
