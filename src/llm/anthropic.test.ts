import { afterEach, describe, expect, it, vi } from 'vitest'
import { createAnthropicClient, FALLBACK_BETA } from './anthropic.ts'
import type { LlmError, LlmRequest } from './client.ts'
import { CALL_LIMITS, HAIKU, OPUS, SONNET } from './models.ts'

// A marker stands for the key. No real call is ever made: fetch is a stub.
const MARKER = 'MARKER-KEY-0000'

interface Sent {
  url: string
  headers: Headers
  body: unknown
}

function stub(...answers: (() => Response | Promise<Response>)[]) {
  const sent: Sent[] = []
  const fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    sent.push({ url: String(input), headers: new Headers(init?.headers), body: JSON.parse(String(init?.body)) })
    return answers[Math.min(sent.length, answers.length) - 1]()
  }) as typeof globalThis.fetch
  return { sent, client: createAnthropicClient(MARKER, { fetch }) }
}

const json = (status: number, body: unknown) => () =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json', 'retry-after-ms': '1' },
  })

const message = (patch: Record<string, unknown> = {}) =>
  json(200, {
    id: 'msg_test',
    type: 'message',
    role: 'assistant',
    model: 'claude-haiku-5-5',
    content: [
      { type: 'thinking', thinking: '', signature: 'x' },
      { type: 'text', text: '{"a":1}' },
    ],
    stop_reason: 'end_turn',
    usage: { input_tokens: 10, cache_read_input_tokens: 20, cache_creation_input_tokens: 30, output_tokens: 40 },
    ...patch,
  })

const apiError = (status: number, type: string, text = 'no', details?: unknown) =>
  json(status, { type: 'error', error: { type, message: `${text} ${MARKER}`, ...(details ? { details } : {}) } })

const request = (patch: Partial<LlmRequest> = {}): LlmRequest => ({
  role: 'understand',
  model: HAIKU.id,
  system: 'SYSTEM',
  user: 'USER',
  ...CALL_LIMITS.understand,
  ...patch,
})

const schema = { type: 'object', properties: {}, required: [], additionalProperties: false }

// The first call loads the SDK, which can be slow when every test file runs.
vi.setConfig({ testTimeout: 30_000 })

afterEach(() => vi.restoreAllMocks())

describe('the request', () => {
  it('sends a cached system block, low effort and the schema to the API with the key in a header', async () => {
    const { sent, client } = stub(message())
    const reply = await client.complete(request({ schema }))
    expect(reply).toEqual({
      ok: true,
      text: '{"a":1}',
      usage: { inputTokens: 10, cachedTokens: 20, cacheWriteTokens: 30, outputTokens: 40 },
    })
    expect(sent).toHaveLength(1)
    expect(sent[0].url).toBe('https://api.anthropic.com/v1/messages')
    // SDK 1.x sends a key as a bearer token.
    expect(sent[0].headers.get('authorization')).toBe(`Bearer ${MARKER}`)
    expect(sent[0].headers.get('x-api-key')).toBeNull()
    expect(sent[0].headers.get('anthropic-beta')).toBeNull()
    expect(sent[0].headers.get('anthropic-dangerous-direct-browser-access')).toBe('true')
    expect(sent[0].body).toMatchSnapshot()
  })

  it.each([SONNET, OPUS])('asks for the fallback model when $name narrates', async (model) => {
    const { sent, client } = stub(message())
    await client.complete(request({ role: 'narrate', model: model.id, ...CALL_LIMITS.narrate }))
    expect(sent[0].headers.get('anthropic-beta')).toBe(FALLBACK_BETA)
    expect(sent[0].body).toMatchSnapshot()
  })

  it('asks for no fallback for a Haiku narrator', async () => {
    const { sent, client } = stub(message())
    await client.complete(request({ role: 'narrate', ...CALL_LIMITS.narrate }))
    expect(sent[0].headers.get('anthropic-beta')).toBeNull()
    expect(sent[0].body).not.toHaveProperty('fallbacks')
  })

  it('reads only the text written after a fallback took over', async () => {
    const { client } = stub(
      message({
        content: [
          { type: 'text', text: 'half a sent' },
          { type: 'fallback', from: { model: 'a' }, to: { model: 'b' } },
          { type: 'text', text: 'The whole of it.' },
        ],
      }),
    )
    expect(await client.complete(request({ role: 'narrate', model: SONNET.id }))).toMatchObject({ text: 'The whole of it.' })
  })
})

describe('what goes wrong', () => {
  it.each<[string, () => Response, LlmError]>([
    ['a refusal', message({ stop_reason: 'refusal', content: [] }), 'refusal'],
    ['the token limit', message({ stop_reason: 'max_tokens' }), 'truncated'],
    ['output that never matched the schema', message({ stop_reason: 'schema_enforcement_failed' }), 'badOutput'],
    ['an unknown stop reason', message({ stop_reason: 'pause_turn' }), 'badOutput'],
    ['no text', message({ content: [] }), 'badOutput'],
    ['a wrong key', apiError(401, 'authentication_error'), 'auth'],
    ['a blocked key', apiError(403, 'permission_error'), 'auth'],
    ['a billing problem', apiError(402, 'billing_error'), 'credit'],
    ['an empty balance', apiError(400, 'invalid_request_error', 'Your credit balance is too low'), 'credit'],
    [
      'a spend cap',
      apiError(429, 'rate_limit_error', 'no', { error_code: 'enforced_spend_limit_reached' }),
      'credit',
    ],
    ['a rate limit', apiError(429, 'rate_limit_error'), 'rateLimit'],
    ['an overload', apiError(529, 'overloaded_error'), 'rateLimit'],
    ['a server error', apiError(500, 'api_error'), 'network'],
    ['a bad request', apiError(400, 'invalid_request_error'), 'network'],
    ['no network', () => { throw new TypeError(`failed with ${MARKER}`) }, 'network'],
  ])('%s', async (_case, answer, error) => {
    const spies = (['log', 'warn', 'error', 'info', 'debug'] as const).map((level) => vi.spyOn(console, level))
    const { client } = stub(answer)
    const reply = await client.complete(request())
    expect(reply).toMatchObject({ ok: false, error })
    expect(JSON.stringify(reply)).not.toContain(MARKER)
    for (const spy of spies) expect(JSON.stringify(spy.mock.calls)).not.toContain(MARKER)
  })

  it('retries once', async () => {
    const { sent, client } = stub(apiError(529, 'overloaded_error'), message())
    expect(await client.complete(request())).toMatchObject({ ok: true })
    expect(sent).toHaveLength(2)
  })

  it('gives up after the time limit', async () => {
    const fetch = ((_input: unknown, init?: RequestInit) =>
      new Promise<Response>((_resolve, reject) => {
        init?.signal?.addEventListener('abort', () => reject(new DOMException('aborted', 'AbortError')))
      })) as typeof globalThis.fetch
    const client = createAnthropicClient(MARKER, { fetch })
    expect(await client.complete(request({ timeoutMs: 5 }))).toEqual({ ok: false, error: 'timeout' })
  })

  it('stops when the caller aborts', async () => {
    const abort = new AbortController()
    abort.abort()
    const { sent, client } = stub(message())
    expect(await client.complete(request({ signal: abort.signal }))).toEqual({ ok: false, error: 'network' })
    expect(sent).toHaveLength(0)
  })
})
