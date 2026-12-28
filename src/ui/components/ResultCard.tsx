// What the last turn did, as values: outcome, roll against chance, HP, tide and
// items. Going and resting show no chance, since they cannot fail.

import type { WorldWords } from '../../content/types.ts'
import { NO_CHANCE_ACTIONS } from '../../sim/constants.ts'
import type { GameState, TurnResult, WorldDef } from '../../sim/types.ts'
import { called, outcomeOf } from '../names.ts'

function summarize(world: WorldDef, turn: TurnResult) {
  let lost = 0
  let healed = 0
  let tide = 0
  const items: string[] = []
  for (const fact of turn.facts) {
    if (fact.kind === 'damage' && fact.who === 'player') lost += fact.amount
    if (fact.kind === 'heal') healed += fact.amount
    if (fact.kind === 'tide') tide += fact.amount
    if (fact.kind === 'itemGained') items.push(`+ ${called(world, fact.item)}`)
    if (fact.kind === 'itemLost') items.push(`− ${called(world, fact.item)}`)
  }
  const hp = [lost > 0 ? `▼ −${lost}` : '', healed > 0 ? `▲ +${healed}` : ''].filter(Boolean).join('  ')
  return { hp, lost, healed, tide, items: items.join(', ') }
}

interface Props {
  world: WorldDef
  words: WorldWords
  state: GameState
}

export function ResultCard({ world, words, state }: Props) {
  const turn = state.log.at(-1)
  if (!turn) {
    return (
      <section className="panel result empty" aria-label="Last result">
        <p>Pick a choice (keys 1 to 5), or type what you do.</p>
        <p className="muted">% is your chance to succeed. The badge is how deadly it is.</p>
      </section>
    )
  }
  const outcome = outcomeOf(turn)
  const certain = NO_CHANCE_ACTIONS.includes(turn.intent.action)
  const change = summarize(world, turn)
  const died = turn.facts.some((fact) => fact.kind === 'died')
  return (
    <section className="panel result" aria-label="Last result" aria-live="polite">
      <dl className="rows">
        <div>
          <dt>Outcome</dt>
          <dd className={`tone-${died ? 'bad' : outcome.tone}`}>
            <span aria-hidden="true">{died ? '✖' : outcome.icon}</span> {died ? 'You died' : outcome.text}
          </dd>
        </div>
        <div>
          <dt>Roll / chance</dt>
          <dd>{certain || turn.chance === null ? 'No roll' : `${turn.roll} / ${turn.chance}%`}</dd>
        </div>
        <div>
          <dt>HP</dt>
          <dd className={change.lost > 0 ? 'tone-bad' : change.healed > 0 ? 'tone-good' : ''}>{change.hp || 'No change'}</dd>
        </div>
        <div>
          <dt>{words.clock}</dt>
          <dd>{change.tide === 0 ? '—' : change.tide > 0 ? `▲ +${change.tide}` : `▼ −${-change.tide}`}</dd>
        </div>
        <div className="wide">
          <dt>Items</dt>
          <dd>{change.items || '—'}</dd>
        </div>
      </dl>
    </section>
  )
}
