// Choice label templates (design section 6). The engine fills {target} and
// {item}. Enemy names have no article, so enemy labels supply "the".

import type { LabelKey } from '../../../sim/types.ts'

export const labels: Record<LabelKey, string[]> = {
  attack: ['Attack the {target}', 'Drive the {target} back', 'Go straight at the {target}'],
  defend: ['Hold your guard', 'Brace your feet and wait for it', 'Stand your ground, knife low'],
  flee: ['Break for {target}', 'Fall back to {target}', 'Scramble for {target}'],
  sneak: ['Slip away to {target}', 'Creep toward {target}', 'Go soft-footed to {target}'],
  study: ['Study the {target}', 'Watch how the {target} moves', 'Look for a weak spot on the {target}'],
  head: ['Head over to {target}', 'Make your way to {target}', 'Go and see {target}'],
  push: ['Push hard for {target}', 'Shoulder through to {target}', 'Stride boldly to {target}'],
  rest: ['Rest a while', 'Sit and catch your breath', 'Get your strength back'],
  investigate: ['Search {target}', 'Look closely around {target}', 'Go over {target} for clues'],
  persuade: ['Win over {target}', 'Make your case to {target}', 'Reason with {target}'],
  intimidate: ['Lean on {target}', 'Press {target} hard', 'Square up to {target}'],
  deceive: ['Spin {target} a story', 'Bluff {target}', 'Feed {target} a half-truth'],
  ask: ['Ask {target} what they know', 'Sound out {target}', 'Put a question to {target}'],
  take: ['Pick up the {target}', 'Take the {target}', 'Help yourself to the {target}'],
  use: ['Use the {item}', 'Reach for your {item}', 'Put your {item} to work'],
}
