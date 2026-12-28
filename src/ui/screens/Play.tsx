// The turn screen. Every region has a fixed size, so nothing moves from one turn
// to the next. State, choices and the text box are meant to fit the first screen. Keys 1 to 5 take a choice. Nothing is taken while typed words are
// being read.

import { useEffect } from 'react'
import type { WorldContent } from '../../content/index.ts'
import { ChoiceList, TravelList } from '../components/ChoiceList.tsx'
import { ConfirmLethal } from '../components/ConfirmLethal.tsx'
import { FreeText } from '../components/FreeText.tsx'
import { Inventory } from '../components/Inventory.tsx'
import { LevelUp } from '../components/LevelUp.tsx'
import { LlmStatus } from '../components/LlmStatus.tsx'
import { ResultCard } from '../components/ResultCard.tsx'
import { StatusPanel } from '../components/StatusPanel.tsx'
import { StoryLog } from '../components/StoryLog.tsx'
import { lockedWays } from '../locks.ts'
import type { ModelSnapshot } from '../modelService.ts'
import { called } from '../names.ts'
import { isNarrow } from '../narrow.ts'
import type { Snapshot, Store } from '../store.ts'
import type { Session } from '../turnRunner.ts'

interface Props {
  content: WorldContent
  store: Store
  session: Session
  snapshot: Snapshot
  model: Pick<ModelSnapshot, 'problem' | 'off'>
  onSettings: () => void
}

export function Play({ content, store, session, snapshot, model, onSettings }: Props) {
  const { world } = content
  const { words } = content.story
  const { state, transcript } = session
  const { options } = state.scene
  const busy = snapshot.reading !== null

  // On a narrow screen the choices lie below the story, so each turn (and the
  // first sight of the screen) goes back up to the state and the newest words.
  useEffect(() => {
    if (isNarrow()) window.scrollTo(0, 0)
  }, [state.turn])

  useEffect(() => {
    const onKey = (event: KeyboardEvent): void => {
      // A held key takes one action, not one per repeat.
      if (event.repeat && (event.key === 'Enter' || /^[1-9]$/.test(event.key))) return event.preventDefault()
      if (event.ctrlKey || event.metaKey || event.altKey) return
      if (event.target instanceof HTMLInputElement || document.querySelector('dialog[open]')) return
      const option = /^[1-9]$/.test(event.key) ? store.getSnapshot().session?.state.scene.options[Number(event.key) - 1] : undefined
      if (!option) return
      event.preventDefault()
      store.send({ type: 'choose', optionId: option.id })
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [store])

  return (
    <main className="play">
      <header>
        <h1>{called(world, state.scene.locationId)}</h1>
        <span className="muted">Turn {state.turn}</span>
        <button type="button" onClick={onSettings}>Settings</button>
        <button type="button" onClick={store.toStart}>Menu</button>
      </header>
      {/* Messages lie over the page, so showing one moves nothing. */}
      <div className="alerts">
        <p className="save-problem" role="alert">
          {snapshot.saveProblem !== null && `⚠ Not saved. ${snapshot.saveProblem}`}
        </p>
        <LlmStatus problem={model.problem} off={model.off} />
      </div>
      {/* The story and the actions come first in focus order. On a narrow screen
          both columns dissolve and the parts are ordered by the stylesheet. */}
      <div className="main">
        <StoryLog opening={content.story.opening} transcript={transcript} writing={snapshot.writing} />
        <ChoiceList disabled={busy} options={options} onChoose={(optionId) => store.send({ type: 'choose', optionId })} />
        <FreeText
          example={state.scene.exits.length > 0 ? called(world, state.scene.exits[0]).replace(/^The /, 'the ') : null}
          notice={snapshot.notice}
          reading={snapshot.reading}
          onSend={store.sendText}
          onStop={store.cancelReading}
        />
        <TravelList
          disabled={busy}
          world={world}
          scene={state.scene}
          locked={lockedWays(content, state)}
          onGo={(target) => store.send({ type: 'intent', intent: { action: 'go', target, item: null }, confirmed: false })}
        />
        {snapshot.pending && <ConfirmLethal pending={snapshot.pending} onConfirm={store.confirm} onCancel={store.cancel} />}
      </div>
      <aside className="side">
        <StatusPanel world={world} words={words} state={state}>
          <LevelUp world={world} words={words} state={state} onTake={store.send} busy={busy} />
        </StatusPanel>
        <ResultCard world={world} words={words} state={state} />
        <Inventory world={world} items={state.player.items} />
      </aside>
    </main>
  )
}
