// The model the tests and the harness use: it replays scripted replies in order,
// or answers each request with a function, and records what it was asked. A
// string stands for a successful reply with that text.

import type { LlmClient, LlmReply, LlmRequest, Usage } from './client.ts'

export type Scripted = string | LlmReply

export interface FakeClient extends LlmClient {
  requests: LlmRequest[]
}

export const FAKE_USAGE: Usage = { inputTokens: 100, cachedTokens: 0, cacheWriteTokens: 0, outputTokens: 20 }

export function createFakeClient(script: Scripted[] | ((request: LlmRequest) => Scripted)): FakeClient {
  const requests: LlmRequest[] = []
  return {
    requests,
    async complete(request) {
      requests.push(request)
      const next = typeof script === 'function' ? script(request) : script[requests.length - 1]
      if (next === undefined) throw new Error('the fake client has no reply left')
      return typeof next === 'string' ? { ok: true, text: next, usage: FAKE_USAGE } : next
    },
  }
}
