// Choice label templates (design section 6). The engine fills {target} and
// {item}. Enemy names have no article, so enemy labels supply "the".

import type { LabelKey } from '../../../sim/types.ts'

export const labels: Record<LabelKey, string[]> = {
  attack: ['Attack the {target}', 'Drive the {target} back', 'Go straight at the {target}'],
  defend: ['Hold your guard', 'Brace and let it come to you'],
  flee: ['Break for {target}', 'Fall back to {target}'],
  sneak: ['Slip away to {target}', 'Creep toward {target}'],
  study: ['Study the {target}', 'Watch how the {target} moves'],
  head: ['Look around toward {target}', 'Make your way to {target}'],
  push: ['Press on to {target}', 'March straight to {target}'],
  rest: ['Rest a while', 'Catch your breath'],
  investigate: ['Search {target}', 'Look closely around {target}'],
  persuade: ['Win over {target}', 'Make your case to {target}'],
  intimidate: ['Lean on {target}', 'Press {target} hard'],
  deceive: ['Spin {target} a story', 'Bluff {target}'],
  ask: ['Ask {target} what they know', 'Sound out {target}'],
  take: ['Pocket the {target}', 'Take the {target}'],
  use: ['Use the {item}', 'Reach for your {item}'],
}
