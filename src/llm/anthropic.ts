// The Claude adapter: the only file that imports the SDK or reaches the network
// (plan Step 15, API docs checked 2026-12-22). It runs in the browser with the
// player's own key. The SDK is loaded on the first call, so a game with no key
// never downloads it.
//
// The key is given to the SDK and nothing else. A call never throws: every
// failure becomes one of the LlmError codes, and no error text, which could
// repeat what was sent, leaves this file.
//
// The system text is cached. Effort is always set, because the default is higher
// than the game needs. Thinking is left to the model and shares max_tokens. The
// narrator alone asks for the server's fallback model on a refusal (D6).

import type Anthropic from '@anthropic-ai/sdk'
import type { LlmClient, LlmError, LlmReply, LlmRequest, Usage } from './client.ts'
import { NARRATOR_MODELS } from './models.ts'

export const API_URL = 'https://api.anthropic.com'
export const FALLBACK_BETA = 'server-side-fallback-2026-07-01'

export interface AnthropicOptions {
  /** A stand-in for the browser's fetch, used by tests. */
  fetch?: typeof globalThis.fetch
}

type Sdk = typeof import('@anthropic-ai/sdk')
type Answer = Anthropic.Message | Anthropic.Beta.BetaMessage

const hasFallback = (request: LlmRequest): boolean =>
  request.role === 'narrate' && NARRATOR_MODELS.some((model) => model.id === request.model && model.fallback)

function body(request: LlmRequest) {
  return {
    model: request.model,
    max_tokens: request.maxTokens,
    system: [{ type: 'text' as const, text: request.system, cache_control: { type: 'ephemeral' as const } }],
    messages: [{ role: 'user' as const, content: request.user }],
    output_config: {
      effort: request.effort,
      ...(request.schema && { format: { type: 'json_schema' as const, schema: request.schema } }),
    },
  }
}

/** The answer as text or the reason there is none. Blocks are read by type. */
function read(message: Answer): LlmReply {
  const usage: Usage = {
    inputTokens: message.usage.input_tokens,
    cachedTokens: message.usage.cache_read_input_tokens ?? 0,
    cacheWriteTokens: message.usage.cache_creation_input_tokens ?? 0,
    outputTokens: message.usage.output_tokens,
  }
  const failed = (error: LlmError): LlmReply => ({ ok: false, error, usage })
  switch (message.stop_reason) {
    case 'end_turn':
    case 'stop_sequence':
      break
    case 'refusal':
      return failed('refusal')
    case 'max_tokens':
    case 'model_context_window_exceeded':
      return failed('truncated')
    // Includes schema_enforcement_failed: the output is to be thrown away.
    default:
      return failed('badOutput')
  }
  let text = ''
  for (const block of message.content) {
    // What a declining model wrote before the fallback took over is dropped.
    if (block.type === 'fallback') text = ''
    else if (block.type === 'text') text += block.text
  }
  return text === '' ? failed('badOutput') : { ok: true, text, usage }
}

/** A thrown call as a code. Only the status, type and error code are looked at. */
function classify(sdk: Sdk, error: unknown): LlmError {
  const { APIConnectionTimeoutError, APIError } = sdk.default
  if (error instanceof APIConnectionTimeoutError) return 'timeout'
  if (!(error instanceof APIError)) return 'network'
  const { status, type } = error
  const code = (error as { errorCode?: unknown }).errorCode
  if (status === 402 || type === 'billing_error' || (typeof code === 'string' && code.includes('spend_limit'))) return 'credit'
  // An exhausted balance or a spend limit can also come back as a plain 400.
  if (status === 400 && /credit balance|spend limit|usage limits/i.test(error.message)) return 'credit'
  if (status === 401 || status === 403) return 'auth'
  if (status === 429 || status === 529 || type === 'overloaded_error') return 'rateLimit'
  return 'network'
}

export function createAnthropicClient(apiKey: string, options: AnthropicOptions = {}): LlmClient {
  let loading: Promise<{ sdk: Sdk; client: Anthropic }> | null = null
  const load = async () => {
    const sdk = await import('@anthropic-ai/sdk')
    const client = new sdk.default({
      // A credential passed here is the client's only one: the SDK reads none from the environment.
      apiKey,
      baseURL: API_URL,
      dangerouslyAllowBrowser: true,
      maxRetries: 1,
      logLevel: 'warn',
      fetch: options.fetch,
    })
    return { sdk, client }
  }

  return {
    async complete(request) {
      let sdk: Sdk | null = null
      try {
        loading ??= load()
        const loaded = await loading
        sdk = loaded.sdk
        const call = { timeout: request.timeoutMs, signal: request.signal }
        const message: Answer = hasFallback(request)
          ? await loaded.client.beta.messages.create({ ...body(request), betas: [FALLBACK_BETA], fallbacks: 'default' }, call)
          : await loaded.client.messages.create(body(request), call)
        return read(message)
      } catch (error) {
        // A failed download of the SDK may work next time.
        if (sdk === null) loading = null
        return { ok: false, error: sdk === null ? 'network' : classify(sdk, error) }
      }
    },
  }
}
