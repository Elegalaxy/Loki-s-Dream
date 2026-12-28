// The offered choices, numbered for the keyboard, the open ways out, and the
// shut ones with the reason, which are plain text and not controls. Five
// slots are always reserved, so nothing below moves when fewer are offered.

import type { Archetype, Option, Scene, WorldDef } from '../../sim/types.ts'
import { CHOICES_MAX_QUIET } from '../../sim/constants.ts'
import type { LockedWay } from '../locks.ts'
import { called, capital } from '../names.ts'
import { DangerBadge } from './shared.tsx'

/** One 16 by 16 line drawing per archetype. */
const ICONS: Record<Archetype, string> = {
  aggressive: 'M3 13 13 3M9 3h4v4M3 9l4 4',
  cautious: 'M8 2 3 4v4c0 3 2 5 5 6 3-1 5-3 5-6V4Z',
  strategic: 'M3 3h10v10H3ZM3 8h10M8 3v10',
  creative: 'M8 2l1.7 4.3L14 8l-4.3 1.7L8 14l-1.7-4.3L2 8l4.3-1.7Z',
  greedy: 'M8 3a5 5 0 1 0 0 10A5 5 0 0 0 8 3ZM8 5.5v5',
  gambit: 'M9 1 3 9h4l-1 6 7-9H9Z',
  stealthy: 'M2 8c2-3 4-4 6-4s4 1 6 4c-2 3-4 4-6 4S4 11 2 8ZM3 13 13 3',
  diplomatic: 'M2 3h12v8H8l-4 3v-3H2Z',
  exploratory: 'M8 2a6 6 0 1 0 0 12A6 6 0 0 0 8 2Zm2.5 3.5-1.5 3.5-3.5 1.5L7 7Z',
}

interface Props {
  options: Option[]
  onChoose: (optionId: string) => void
  disabled?: boolean
}

export function ChoiceList({ options, onChoose, disabled = false }: Props) {
  return (
    <ol className="choices" aria-label="Choices">
      {Array.from({ length: CHOICES_MAX_QUIET }, (_, index) => {
        const option = options[index]
        return (
          <li key={index}>
            {option && (
              <button
                type="button"
                className="choice"
                disabled={disabled}
                // The second click of a double click must not take the next turn's choice.
                onClick={(event) => event.detail < 2 && onChoose(option.id)}
              >
                <kbd>{index + 1}</kbd>
                <span className="choice-label">{option.label}</span>
                <span className="choice-meta">
                  <span className={`kind kind-${option.archetype}`}>
                    <svg viewBox="0 0 16 16" aria-hidden="true">
                      <path d={ICONS[option.archetype]} />
                    </svg>
                    {capital(option.archetype)}
                  </span>
                  <span className="chance">{option.chance === null ? 'No roll' : `${option.chance}%`}</span>
                  <DangerBadge danger={option.danger} />
                </span>
              </button>
            )}
          </li>
        )
      })}
    </ol>
  )
}

interface TravelProps {
  world: WorldDef
  scene: Scene
  onGo: (locationId: string) => void
  disabled?: boolean
  /** Ways the player knows of that are shut. */
  locked: LockedWay[]
}

export function TravelList({ world, scene, onGo, disabled = false, locked }: TravelProps) {
  const blocked = scene.enemies.length > 0
  return (
    <section className="travel" aria-labelledby="travel-title">
      <h2 id="travel-title">
        Travel {blocked && <span className="hint">Enemies block the way</span>}
      </h2>
      <ul>
        {scene.exits.map((exit) => (
          <li key={exit}>
            <button type="button" disabled={blocked || disabled} onClick={(event) => event.detail < 2 && onGo(exit)}>
              <span aria-hidden="true">→</span> {called(world, exit)}
            </button>
          </li>
        ))}
      </ul>
      {locked.length > 0 && (
        <ul className="locks" aria-label="Locked ways">
          {locked.map((way) => (
            <li key={way.to}>
              <span className="muted">{capital(way.name)}</span> <span className="lock-reason">Locked: {way.reason}</span>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
