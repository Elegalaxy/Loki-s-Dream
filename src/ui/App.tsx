// Picks the screen from the store. The one store and model service are made here,
// over the browser's storage when it will give any.

import { useState, useSyncExternalStore } from 'react'
import { drafts, worlds } from '../content/index.ts'
import type { KeyValue } from '../persist/save.ts'
import { Ending } from './screens/Ending.tsx'
import { createModelService } from './modelService.ts'
import { Play } from './screens/Play.tsx'
import { Settings } from './screens/Settings.tsx'
import { Start } from './screens/Start.tsx'
import { fakeMode } from './devClient.ts'
import { createStore } from './store.ts'

function browserStorage(): KeyValue | null {
  try {
    return window.localStorage
  } catch {
    return null
  }
}

const newSeed = (): string => crypto.getRandomValues(new Uint32Array(2)).join('-')
const storage = browserStorage()
/** Development only: `?fake` plays with a scripted model, and the build leaves it out. */
const fake = import.meta.env.DEV ? fakeMode(window.location.search) : null
/** With no storage there is nowhere to keep a key, and saving one says so. */
const kept = storage ?? { getItem: () => null, setItem: refuse, removeItem: refuse }
const service = fake ? createModelService(fake.storage(kept), fake.client) : createModelService(kept)
/** Development only: `?drafts` adds the unfinished worlds to the picker. The build ignores it, though their data is still bundled. */
const drafting = import.meta.env.DEV && new URLSearchParams(window.location.search).has('drafts')
const picks = drafting ? [...worlds, ...drafts] : worlds
const store = createStore(picks, storage, newSeed, service)

function refuse(): never {
  throw new Error('no storage')
}

export default function App() {
  const snapshot = useSyncExternalStore(store.subscribe, store.getSnapshot)
  const { content, session } = snapshot
  const [settings, setSettings] = useState(false)
  const model = useSyncExternalStore(service.subscribe, service.getSnapshot)
  if (settings) return <Settings service={service} onBack={() => setSettings(false)} />
  const openSettings = (): void => setSettings(true)
  if (!session) {
    return (
      <Start
        worlds={picks}
        saved={snapshot.saved}
        lastWorld={snapshot.lastWorld}
        notice={snapshot.notice}
        onContinue={store.continueGame}
        onNew={store.newGame}
        onSettings={openSettings}
      />
    )
  }
  return session.state.phase === 'ended' ? (
    <Ending
      content={content}
      session={session}
      saveProblem={snapshot.saveProblem}
      writing={snapshot.writing}
      onDone={store.toStart}
    />
  ) : (
    <Play content={content} store={store} session={session} snapshot={snapshot} model={model} onSettings={openSettings} />
  )
}
