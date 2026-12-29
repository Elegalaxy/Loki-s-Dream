// Pick a world, then continue its saved game or start a new one with the stat
// spend. Each world has its own save slot. Anything already in the chosen one,
// readable or not, is replaced only after the player says so.

import { useState } from 'react'
import type { WorldContent } from '../../content/index.ts'
import type { LoadResult } from '../../persist/save.ts'
import { HP_MAX, STAT_BASE, STAT_START_MAX, STAT_START_POINTS } from '../../sim/constants.ts'
import { STATS, type Stat } from '../../sim/types.ts'
import { Dialog } from '../components/shared.tsx'
import { called, STAT_NAMES } from '../names.ts'

const STAT_USES: Record<Stat, string> = {
  might: 'Attack',
  agility: 'Sneak, flee, travel',
  wits: 'Investigate, use',
  presence: 'Talk',
}

/** Where a saved game stands, inside a world's card. */
function SaveStatus({ content, saved }: { content: WorldContent; saved: LoadResult | null }) {
  if (saved === null) return <span className="muted">No saved game</span>
  if (!saved.ok) return <span className="tone-bad">⚠ Save cannot be loaded</span>
  const { turn, player, ending, scene } = saved.state
  return (
    <span className="grid">
      <span><span className="key">Turn</span><strong>{turn}</strong></span>
      <span><span className="key">Level</span><strong>{player.level}</strong></span>
      <span><span className="key">HP</span><strong>{player.hp}/{HP_MAX}</strong></span>
      <span className="place">
        <span className="key">{ending === null ? 'Place' : 'Ending'}</span>
        <strong>{ending === null ? called(content.world, scene.locationId) : content.world.endings[ending].name}</strong>
      </span>
    </span>
  )
}

interface Props {
  worlds: WorldContent[]
  /** By world id. */
  saved: Record<string, LoadResult | null>
  lastWorld: string | null
  notice: string | null
  onContinue: (worldId: string) => void
  onNew: (worldId: string, stats: Record<Stat, number>, replace: boolean) => void
  onSettings: () => void
}

export function Start({ worlds, saved: slots, lastWorld, notice, onContinue, onNew, onSettings }: Props) {
  const [chosen, setChosen] = useState(() => {
    // The world played last; without one on record, the first with a game under way.
    if (worlds.some(({ world }) => world.id === lastWorld)) return lastWorld
    const inPlay = worlds.find(({ world }) => {
      const slot = slots[world.id]
      return slot?.ok === true && slot.state.phase === 'play'
    })
    return (inPlay ?? worlds[0]).world.id
  })
  const content = worlds.find(({ world }) => world.id === chosen) ?? worlds[0]
  const worldId = content.world.id
  const saved = slots[worldId] ?? null
  const [stats, setStats] = useState<Record<Stat, number>>({ might: STAT_BASE, agility: STAT_BASE, wits: STAT_BASE, presence: STAT_BASE })
  const [asking, setAsking] = useState(false)
  const left = STAT_START_POINTS - STATS.reduce((sum, stat) => sum + stats[stat] - STAT_BASE, 0)
  const broken = saved !== null && !saved.ok
  // A finished story has nothing left to lose.
  const needsAsking = broken || (saved?.ok === true && saved.state.phase === 'play')
  const begin = (): void => (needsAsking ? setAsking(true) : onNew(worldId, stats, false))

  return (
    <main className="start">
      <h1>Loki's Dream</h1>
      {worlds.length === 1 ? (
        <p className="muted">{content.world.name}</p>
      ) : (
        <fieldset className="worlds">
          <legend>World</legend>
          {worlds.map((other) => (
            <label key={other.world.id} className={slots[other.world.id]?.ok ? 'played' : undefined}>
              <input
                type="radio"
                name="world"
                checked={other.world.id === worldId}
                onChange={() => setChosen(other.world.id)}
              />
              <strong>{other.world.name}</strong>
              <span className="muted tagline">{other.story.words.tagline}</span>
              <SaveStatus content={other} saved={slots[other.world.id] ?? null} />
            </label>
          ))}
        </fieldset>
      )}

      {saved?.ok && (
        <section className="panel saved" aria-labelledby="saved-title">
          {/* The chosen card may be off a small screen, so the panel names it. */}
          <h2 id="saved-title">{worlds.length === 1 ? 'Saved game' : `Saved game: ${content.world.name}`}</h2>
          {/* With more worlds than one, the chosen card above already shows these. */}
          {worlds.length === 1 && (
            <dl className="grid">
              <div><dt>Turn</dt><dd>{saved.state.turn}</dd></div>
              <div><dt>Level</dt><dd>{saved.state.player.level}</dd></div>
              <div><dt>HP</dt><dd>{saved.state.player.hp}/{HP_MAX}</dd></div>
              <div>
                <dt>{saved.state.ending === null ? 'Place' : 'Ending'}</dt>
                <dd>
                  {saved.state.ending === null
                    ? called(content.world, saved.state.scene.locationId)
                    : content.world.endings[saved.state.ending].name}
                </dd>
              </div>
            </dl>
          )}
          <button type="button" className="primary" onClick={() => onContinue(worldId)}>Continue</button>
        </section>
      )}

      {broken && (
        <section className="panel error" role="alert">
          <h2><span aria-hidden="true">⚠</span> The saved game could not be loaded</h2>
          <p>{saved.reason}</p>
          <p className="muted">It is still there. Starting a new game asks before replacing it.</p>
        </section>
      )}

      <section className="panel" aria-labelledby="new-title">
        <h2 id="new-title">New game</h2>
        <p>Points left: <strong>{left}</strong> of {STAT_START_POINTS}</p>
        <ul className="picks">
          {STATS.map((stat) => (
            <li key={stat}>
              <span>
                {STAT_NAMES[stat]}
                <span className="hint">{STAT_USES[stat]}</span>
              </span>
              <span className="stepper">
                <button
                  type="button"
                  aria-label={`Lower ${STAT_NAMES[stat]}`}
                  disabled={stats[stat] <= STAT_BASE}
                  onClick={() => setStats({ ...stats, [stat]: stats[stat] - 1 })}
                >
                  −
                </button>
                <output aria-label={STAT_NAMES[stat]}>{stats[stat]}</output>
                <button
                  type="button"
                  aria-label={`Raise ${STAT_NAMES[stat]}`}
                  disabled={left === 0 || stats[stat] >= STAT_START_MAX}
                  onClick={() => setStats({ ...stats, [stat]: stats[stat] + 1 })}
                >
                  +
                </button>
              </span>
            </li>
          ))}
        </ul>
        <button type="button" className={saved?.ok ? '' : 'primary'} disabled={left > 0} onClick={begin}>
          Start new game
        </button>
        <p className="hint">{left > 0 ? `Spend all ${STAT_START_POINTS} points to start.` : 'Ready.'}</p>
        {notice !== null && <p className="notice" role="alert">⚠ {notice}</p>}
      </section>

      <button type="button" onClick={onSettings}>Settings</button>

      {asking && (
        <Dialog title={`Replace the saved game in ${content.world.name}?`} onClose={() => setAsking(false)}>
          <p>{broken ? 'The save that could not be loaded will be erased.' : 'Your game in progress will be erased.'} This cannot be undone.</p>
          <div className="actions">
            <button type="button" autoFocus onClick={() => setAsking(false)}>Keep it</button>
            <button
              type="button"
              className="destructive"
              onClick={() => {
                setAsking(false)
                onNew(worldId, stats, true)
              }}
            >
              Replace
            </button>
          </div>
        </Dialog>
      )}
    </main>
  )
}
