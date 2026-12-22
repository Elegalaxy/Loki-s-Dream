// Picks the screen from the store. The one store and model service are made here,
// over the browser's storage when it will give any.

import { useState, useSyncExternalStore } from 'react'
import { ebbDoors } from '../content/index.ts'
import type { KeyValue } from '../persist/save.ts'
import { Ending } from './screens/Ending.tsx'
import { createModelService } from './modelService.ts'
import { Play } from './screens/Play.tsx'
import { Settings } from './screens/Settings.tsx'
import { Start } from './screens/Start.tsx'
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
const store = createStore(ebbDoors, storage, newSeed)
/** With no storage there is nowhere to keep a key, and saving one says so. */
const service = createModelService(storage ?? { getItem: () => null, setItem: refuse, removeItem: refuse })

function refuse(): never {
  throw new Error('no storage')
}

export default function App() {
  const snapshot = useSyncExternalStore(store.subscribe, store.getSnapshot)
  const { session } = snapshot
  const [settings, setSettings] = useState(false)
  if (settings) return <Settings service={service} onBack={() => setSettings(false)} />
  const openSettings = (): void => setSettings(true)
  if (!session) {
    return (
      <Start
        content={ebbDoors}
        saved={snapshot.saved}
        notice={snapshot.notice}
        onContinue={store.continueGame}
        onNew={store.newGame}
        onSettings={openSettings}
      />
    )
  }
  return session.state.phase === 'ended' ? (
    <Ending content={ebbDoors} session={session} saveProblem={snapshot.saveProblem} onDone={store.toStart} />
  ) : (
    <Play content={ebbDoors} store={store} session={session} snapshot={snapshot} onSettings={openSettings} />
  )
}
