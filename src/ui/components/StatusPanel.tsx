// The player's state at a glance. Every row is always there, so values changing
// never moves anything.

import type { ReactNode } from 'react'
import type { WorldWords } from '../../content/types.ts'
import { HP_MAX, LEVEL_CAP, XP_PER_LEVEL } from '../../sim/constants.ts'
import { rankFor } from '../../sim/progress.ts'
import { STATS, type GameState, type WorldDef } from '../../sim/types.ts'
import { capital, STAT_NAMES } from '../names.ts'

interface Props {
  world: WorldDef
  words: WorldWords
  state: GameState
  /** The level-up button, kept beside HP. */
  children?: ReactNode
}

export function StatusPanel({ world, words, state, children }: Props) {
  const { player, dive } = state
  const hpTone = player.hp <= 25 ? 'tone-bad' : player.hp <= 50 ? 'tone-warn' : ''
  return (
    <section className="panel status" aria-label="Status">
      <div className="hp">
        <span className="label">HP</span>
        <meter aria-label="HP" min={0} max={HP_MAX} low={26} high={51} optimum={HP_MAX} value={player.hp} />
        <strong className={hpTone}>{hpTone && <span aria-hidden="true">⚠ </span>}{player.hp}/{HP_MAX}</strong>
        {children}
      </div>
      <dl className="grid">
        <div>
          <dt>{words.clock}</dt>
          <dd className={dive && dive.tide <= 3 ? 'tone-bad' : ''}>
            {dive === null ? '—' : dive.tide === 0 ? '⚠ 0 left' : `${dive.tide} left`}
          </dd>
        </div>
        <div><dt>Level</dt><dd>{player.level}</dd></div>
        <div><dt>Rank</dt><dd>{rankFor(world, player.level)}</dd></div>
        <div><dt>XP</dt><dd>{player.level >= LEVEL_CAP ? 'Max' : `${player.xp % XP_PER_LEVEL}/${XP_PER_LEVEL}`}</dd></div>
        {STATS.map((stat) => (
          <div key={stat}><dt>{STAT_NAMES[stat]}</dt><dd>{player.stats[stat]}</dd></div>
        ))}
      </dl>
      <ul className="badges statuses" aria-label="Statuses">
        {player.status.length === 0 && <li className="hint">No statuses</li>}
        {player.status.map((status) => (
          <li key={status.id} className="badge">{capital(status.id)} · {status.turns}</li>
        ))}
      </ul>
    </section>
  )
}
