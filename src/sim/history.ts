// The fact summary the narrator gets with the last few turns of prose (design
// section 13.2). The most important events are kept first, then the newest,
// until the word budget is spent. What is kept is told in the order it happened.

import { SUMMARY_MAX_WORDS } from './constants.ts'
import { storyEvents } from './facts.ts'
import type { GameState, WorldDef } from './types.ts'

export const wordCount = (text: string): number => text.split(/\s+/).filter(Boolean).length

export function buildSummary(state: GameState, world: WorldDef): string {
  const events = storyEvents(state, world)
  const byWeight = [...events].sort((a, b) => a.rank - b.rank || b.turn - a.turn)
  const kept = new Set<(typeof events)[number]>()
  const said = new Set<string>()
  let words = 0
  for (const event of byWeight) {
    const length = wordCount(event.text)
    if (said.has(event.text) || words + length > SUMMARY_MAX_WORDS) continue
    said.add(event.text)
    kept.add(event)
    words += length
  }
  return events
    .filter((event) => kept.has(event))
    .sort((a, b) => a.turn - b.turn || a.rank - b.rank)
    .map((event) => event.text)
    .join(' ')
}
