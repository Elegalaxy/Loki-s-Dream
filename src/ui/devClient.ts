// Development only: a scripted model for trying the screens with no key and no
// network. `?fake` answers well; `?fake=slow` takes longer; `?fake=auth`,
// `credit`, `rateLimit` and `refusal` fail every call that way. App.tsx asks for
// it only in development, so the build does not carry it.
//
// The key, the token count and the playtest report are held in memory, so the browser's real ones are
// never touched.

import { LLM_ERRORS, type LlmClient, type LlmReply, type LlmRequest } from '../llm/client.ts'
import { API_KEY_KEY } from '../persist/apiKey.ts'
import { PLAYTEST_KEY } from '../persist/playtest.ts'
import type { KeyValue } from '../persist/save.ts'
import { USAGE_KEY } from '../persist/settings.ts'

const NO_USAGE = { inputTokens: 100, cachedTokens: 0, cacheWriteTokens: 0, outputTokens: 20 }

/** Words the scripted reading knows. Anything else is an improvisation. */
function reading(user: string): Record<string, unknown> {
  const words = (/PLAYER TEXT[^\n]*\n(.*)/.exec(user)?.[1] ?? '').toLowerCase()
  const enemy = /^enemies: (\w+)/m.exec(user)?.[1]
  const base = { action: 'improvise', target: null, item: null, manner: null, approach: 'cunning', goal: null, needs: [], absent: null, confidence: 0.9 }
  if (words.includes('rest')) return { ...base, action: 'rest' }
  if (words.includes('dragon')) return { ...base, action: 'attack', absent: 'dragon' }
  if (words.includes('attack') && enemy && enemy !== 'none') return { ...base, action: 'attack', target: enemy }
  if (words.includes('look')) return { ...base, action: 'investigate' }
  return base
}

function scripted(request: LlmRequest, count: number): string {
  if (request.role === 'understand') return JSON.stringify(reading(request.user))
  if (request.role === 'extract') {
    return JSON.stringify({ gained: [], lost: [], actors: [], endsAt: null, died: [], playerDies: false })
  }
  return `Scripted passage ${count}. You take a breath and the moment passes.`
}

export function fakeMode(search: string) {
  const mode = new URLSearchParams(search).get('fake')
  if (mode === null) return null
  const failure = LLM_ERRORS.find((error) => error === mode)
  let count = 0
  const client: LlmClient = {
    async complete(request): Promise<LlmReply> {
      await new Promise((resolve) => setTimeout(resolve, mode === 'slow' ? 8000 : 1500))
      if (request.signal?.aborted) return { ok: false, error: 'network' }
      if (failure) return { ok: false, error: failure }
      count += 1
      return { ok: true, text: scripted(request, count), usage: NO_USAGE }
    },
  }
  return {
    client: () => client,
    storage(real: KeyValue): KeyValue {
      const held = new Map<string, string | null>([[API_KEY_KEY, 'scripted'], [USAGE_KEY, null], [PLAYTEST_KEY, null]])
      return {
        getItem: (name) => (held.has(name) ? held.get(name)! : real.getItem(name)),
        setItem: (name, value) => void (held.has(name) ? held.set(name, value) : real.setItem(name, value)),
        removeItem: (name) => void (held.has(name) ? held.set(name, null) : real.removeItem(name)),
      }
    },
  }
}
