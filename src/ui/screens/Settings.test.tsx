import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { createFakeClient } from '../../llm/fake.ts'
import { API_KEY_KEY } from '../../persist/apiKey.ts'
import type { KeyValue } from '../../persist/save.ts'
import { createModelService } from '../modelService.ts'
import { Settings } from './Settings.tsx'

const MARKER = 'MARKER-KEY-0000'

describe('the settings screen', () => {
  it('shows that a key is saved without putting it on the page', () => {
    const values = new Map([[API_KEY_KEY, MARKER]])
    const storage: KeyValue = {
      getItem: (key) => values.get(key) ?? null,
      setItem: (key, value) => void values.set(key, value),
      removeItem: (key) => void values.delete(key),
    }
    const service = createModelService(storage, () => createFakeClient([]))
    service.record([{ role: 'narrate', model: 'claude-sonnet-5-6', usage: { inputTokens: 1000, cachedTokens: 0, cacheWriteTokens: 0, outputTokens: 1000 } }])
    const page = renderToStaticMarkup(<Settings service={service} onBack={() => {}} />)
    expect(page).toContain('Key saved')
    expect(page).toContain('type="password"')
    expect(page).toContain('$0.0120')
    expect(page).not.toContain(MARKER)
  })
})
