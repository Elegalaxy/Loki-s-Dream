// The turn screen. Every region has a fixed size, so nothing moves from one turn
// to the next. Keys 1 to 5 take a choice.

import { useEffect } from 'react'
import type { WorldContent } from '../../content/index.ts'
import { ChoiceList, TravelList } from '../components/ChoiceList.tsx'
import { FreeText } from '../components/FreeText.tsx'
import { Inventory } from '../components/Inventory.tsx'
import { LevelUp } from '../components/LevelUp.tsx'
import { ResultCard } from '../components/ResultCard.tsx'
import { StatusPanel } from '../components/StatusPanel.tsx'
import { StoryLog } from '../components/StoryLog.tsx'
import { called } from '../names.ts'
import type { Snapshot, Store } from '../store.ts'
import type { Session } from '../turnRunner.ts'

interface Props {
  content: WorldContent
  store: Store
  session: Session
  snapshot: Snapshot
  onSettings: () => void
}

export function Play({ content, store, session, snapshot, onSettings }: Props) {
  const { world } = content
  const { state, transcript } = session
  const { options } = state.scene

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
      <p className="save-problem" role="alert">
        {snapshot.saveProblem !== null && `⚠ Not saved. ${snapshot.saveProblem}`}
      </p>
      <aside className="side">
        <StatusPanel world={world} state={state} />
        <LevelUp world={world} state={state} onTake={store.send} />
      </aside>
      <div className="main">
        <StoryLog transcript={transcript} />
        <ResultCard world={world} state={state} />
        <ChoiceList options={options} onChoose={(optionId) => store.send({ type: 'choose', optionId })} />
        <TravelList
          world={world}
          scene={state.scene}
          onGo={(target) => store.send({ type: 'intent', intent: { action: 'go', target, item: null }, confirmed: false })}
        />
        <FreeText
          notice={snapshot.notice}
          pending={snapshot.pending}
          onSend={store.sendText}
          onConfirm={store.confirm}
          onCancel={store.cancel}
        />
      </div>
      <Inventory world={world} items={state.player.items} />
    </main>
  )
}
