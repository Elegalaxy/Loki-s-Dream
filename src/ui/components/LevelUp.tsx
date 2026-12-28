// Stat points and skill picks, taken in a dialog so the page does not move. They
// cost no turn and can wait.

import { useState } from 'react'
import type { WorldWords } from '../../content/types.ts'
import { CHANCE_SKILL_BONUS, STAT_MAX } from '../../sim/constants.ts'
import { STATS, type Command, type GameState, type WorldDef } from '../../sim/types.ts'
import { capital, STAT_NAMES } from '../names.ts'
import { Dialog } from './shared.tsx'

interface Props {
  world: WorldDef
  words: WorldWords
  state: GameState
  onTake: (command: Command) => void
  /** While typed words are being read. */
  busy?: boolean
}

export function LevelUp({ world, words, state, onTake, busy = false }: Props) {
  const [open, setOpen] = useState(false)
  const { points, skillPicks, stats, skills } = state.player
  const waiting = points + skillPicks
  return (
    <>
      <button type="button" className={waiting > 0 ? 'level-up ready' : 'level-up'} onClick={() => setOpen(true)}>
        {waiting > 0 ? `▲ Level up (${waiting})` : 'Skills'}
      </button>
      {open && (
        <Dialog title="Level up" onClose={() => setOpen(false)}>
          <h3>Stat points: {points}</h3>
          {points === 0 && <p className="hint">You have no point to spend.</p>}
          <ul className="picks">
            {STATS.map((stat) => (
              <li key={stat}>
                <span>{STAT_NAMES[stat]} <strong>{stats[stat]}</strong>/{STAT_MAX}</span>
                <button
                  type="button"
                  aria-label={`Raise ${STAT_NAMES[stat]}`}
                  disabled={busy || points === 0 || stats[stat] >= STAT_MAX}
                  onClick={() => onTake({ type: 'spendPoint', stat })}
                >
                  +1
                </button>
              </li>
            ))}
          </ul>
          <h3>Skill picks: {skillPicks}</h3>
          {skillPicks === 0 && <p className="hint">Skills are picked at levels 3, 5, 7 and 9.</p>}
          <ul className="picks">
            {Object.values(world.skills).map((skill) => {
              const known = skills.includes(skill.id)
              return (
                <li key={skill.id}>
                  <span>
                    {skill.name}
                    <span className="hint">
                      +{CHANCE_SKILL_BONUS}% {skill.actions.map((action) => capital(action.replace('_', ' '))).join(', ')}
                      {skill.duringTide ? `, ${words.outOfClock}` : ''}
                    </span>
                  </span>
                  <button
                    type="button"
                    aria-label={`Learn ${skill.name}`}
                    disabled={busy || known || skillPicks === 0}
                    onClick={() => onTake({ type: 'learnSkill', skill: skill.id })}
                  >
                    {known ? '✓ Known' : 'Learn'}
                  </button>
                </li>
              )
            })}
          </ul>
          <div className="actions">
            <button type="button" onClick={() => setOpen(false)}>Close</button>
          </div>
        </Dialog>
      )}
    </>
  )
}
