// Choice labels are authored templates that the engine fills in (design section
// 6). A template with a slot nothing fills is never shown.

import { nextInt } from './rng.ts'
import type { RngStream, WorldDef } from './types.ts'

export type Slots = Partial<Record<'target' | 'item', string>>

/** The display name of anything with an id in the world. */
export function nameOf(world: WorldDef, id: string): string | undefined {
  for (const table of [world.locations, world.npcs, world.enemies, world.items]) {
    if (Object.hasOwn(table, id)) return table[id].name
  }
  return undefined
}

/** Null when a slot in the template has no value. */
export function fillLabel(template: string, slots: Slots): string | null {
  let complete = true
  const text = template.replace(/\{(\w+)\}/g, (match, slot: string) => {
    const value = Object.hasOwn(slots, slot) ? slots[slot as keyof Slots] : undefined
    if (value === undefined) complete = false
    return value ?? match
  })
  return complete ? text : null
}

/** One of the variants that can be filled, or null when none can. Draws only between several. */
export function pickLabel(stream: RngStream, templates: string[], slots: Slots): string | null {
  const filled = templates.map((template) => fillLabel(template, slots)).filter((text) => text !== null)
  if (filled.length <= 1) return filled[0] ?? null
  return filled[nextInt(stream, 0, filled.length - 1)]
}
