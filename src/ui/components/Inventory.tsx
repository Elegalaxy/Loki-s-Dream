// What is carried. Read only: items are used through a choice or by saying so.

import type { WorldDef } from '../../sim/types.ts'
import { called } from '../names.ts'

export function Inventory({ world, items }: { world: WorldDef; items: string[] }) {
  const counts = new Map<string, number>()
  for (const item of items) counts.set(item, (counts.get(item) ?? 0) + 1)
  return (
    <section className="panel inventory" aria-labelledby="inventory-title" tabIndex={0}>
      <h2 id="inventory-title">Inventory <span className="hint">{items.length}</span></h2>
      {items.length === 0 ? (
        <p className="muted">You carry nothing.</p>
      ) : (
        <ul>
          {[...counts].map(([id, count]) => (
            <li key={id}>
              <span>{called(world, id)}</span>
              <span className="muted">×{count}</span>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
