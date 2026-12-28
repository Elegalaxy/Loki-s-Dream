// The story is over: which ending, how it is told, and where the player stood.

import { useEffect } from 'react'
import type { WorldContent } from '../../content/index.ts'
import { rankFor } from '../../sim/progress.ts'
import { EntryText, StoryLog } from '../components/StoryLog.tsx'
import { isNarrow } from '../narrow.ts'
import type { Session } from '../turnRunner.ts'

interface Props {
  content: WorldContent
  session: Session
  saveProblem: string | null
  writing: readonly number[]
  onDone: () => void
}

export function Ending({ content, session, saveProblem, writing, onDone }: Props) {
  const { world } = content
  const { state, transcript } = session
  // The last choice may have been far down the page.
  useEffect(() => {
    if (isNarrow()) window.scrollTo(0, 0)
  }, [])
  const last = transcript.at(-1)
  const deaths = state.log.filter((turn) => turn.facts.some((fact) => fact.kind === 'died')).length
  return (
    <main className="ending">
      <p className="muted">The end</p>
      <h1>{world.endings[state.ending!].name}</h1>
      <div className="panel" aria-live="polite">{last && <EntryText entry={last} writing={writing} />}</div>
      <dl className="grid panel">
        <div><dt>Turns</dt><dd>{state.turn}</dd></div>
        <div><dt>Level</dt><dd>{state.player.level}</dd></div>
        <div><dt>Rank</dt><dd>{rankFor(world, state.player.level)}</dd></div>
        <div><dt>Deaths</dt><dd>{deaths}</dd></div>
      </dl>
      {saveProblem !== null && <p className="notice" role="alert">⚠ Not saved. {saveProblem}</p>}
      <details>
        <summary>The whole story</summary>
        <StoryLog opening={content.story.opening} transcript={transcript} writing={writing} />
      </details>
      <button type="button" className="primary" onClick={onDone}>Back to start</button>
    </main>
  )
}
