// Continue a saved game or start a new one with the stat spend. Anything already
// in the save slot, readable or not, is replaced only after the player says so.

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

interface Props {
  content: WorldContent
  saved: LoadResult | null
  notice: string | null
  onContinue: () => void
  onNew: (stats: Record<Stat, number>, replace: boolean) => void
  onSettings: () => void
}

export function Start({ content, saved, notice, onContinue, onNew, onSettings }: Props) {
  const [stats, setStats] = useState<Record<Stat, number>>({ might: STAT_BASE, agility: STAT_BASE, wits: STAT_BASE, presence: STAT_BASE })
  const [asking, setAsking] = useState(false)
  const left = STAT_START_POINTS - STATS.reduce((sum, stat) => sum + stats[stat] - STAT_BASE, 0)
  const broken = saved !== null && !saved.ok
  // A finished story has nothing left to lose.
  const needsAsking = broken || (saved?.ok === true && saved.state.phase === 'play')
  const begin = (): void => (needsAsking ? setAsking(true) : onNew(stats, false))

  return (
    <main className="start">
      <h1>Loki's Dream</h1>
      <p className="muted">{content.world.name}</p>

      {saved?.ok && (
        <section className="panel" aria-labelledby="saved-title">
          <h2 id="saved-title">Saved game</h2>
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
          <button type="button" className="primary" onClick={onContinue}>Continue</button>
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
        <Dialog title="Replace the saved game?" onClose={() => setAsking(false)}>
          <p>{broken ? 'The save that could not be loaded will be erased.' : 'Your game in progress will be erased.'} This cannot be undone.</p>
          <div className="actions">
            <button type="button" autoFocus onClick={() => setAsking(false)}>Keep it</button>
            <button
              type="button"
              className="destructive"
              onClick={() => {
                setAsking(false)
                onNew(stats, true)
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
