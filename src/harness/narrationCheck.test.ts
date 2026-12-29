// The narration check over the states the bots reach, in every world: the plain
// template account of each turn must pass, and a line naming someone or
// something that is not there must not.

import { describe, expect, it } from 'vitest'
import { worlds } from '../content/index.ts'
import { checkKeywords, type CheckContext } from '../llm/check.ts'
import { renderTurn } from '../llm/template.ts'
import type { GameState } from '../sim/types.ts'
import { BOT_NAMES } from './bots.ts'
import { playRun } from './run.ts'

const SEEDS = 1

describe.each(worlds.map((content) => [content.story.words.tagline, content] as const))('%s', (_, content) => {
  const { world, story } = content

  it('passes every template account and catches an absent person', () => {
    const rejected: string[] = []
    const missed: string[] = []
    let turns = 0
    for (const bot of BOT_NAMES) {
      for (let seed = 0; seed < SEEDS; seed += 1) {
        let previous: GameState | null = null
        playRun(bot, `narration-${seed}`, (_choice, turn, after) => {
          const context: CheckContext = { content, before: previous ?? after, after, turn, told: [] }
          previous = after
          turns += 1
          const text = renderTurn({ world, story, flags: after.flags }, turn)
          // The template may run past the model's word limit at an ending.
          // As in the game, the narrator is told the account, so only a death can go wrong.
          for (const found of checkKeywords(text, { ...context, told: [text] })) {
            if (found.kind !== 'tooLong') rejected.push(`${found.detail}: ${text}`)
          }
          const here = [context.before, after].flatMap((state) => state.scene.npcs)
          const absent = Object.values(world.npcs).find(
            (npc) => !here.includes(npc.id) && !content.remembered.includes(npc.id) && !turn.facts.some((fact) => 'npc' in fact && fact.npc === npc.id) && turn.intent.target !== npc.id,
          )!
          if (checkKeywords(`${absent.name} takes you by the arm.`, context).length === 0) missed.push(absent.name)
        }, world)
      }
    }
    expect(turns).toBeGreaterThan(500)
    expect(rejected).toEqual([])
    expect(missed).toEqual([])
  }, 60_000)
})
