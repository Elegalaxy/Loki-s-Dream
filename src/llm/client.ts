// The one shape every model call takes (plan Step 13). The game and the tests
// speak to an LlmClient, so the model can change and no test reaches a real one.
// A reply is untrusted text or a typed error; a client that throws is treated as
// a network failure.

export type LlmRole = 'understand' | 'narrate' | 'extract'

/** A JSON schema for structured output. */
export type JsonSchema = Record<string, unknown>

export interface LlmRequest {
  role: LlmRole
  model: string
  /** The same for every turn of a world, so it can be cached. */
  system: string
  /** What changes from turn to turn. */
  user: string
  /** Set when the reply must be JSON of this shape. */
  schema?: JsonSchema
  maxTokens: number
  effort: 'low'
  timeoutMs: number
  signal?: AbortSignal
}

export const LLM_ERRORS = [
  'auth', 'credit', 'rateLimit', 'network', 'timeout', 'refusal', 'truncated', 'badOutput',
] as const
export type LlmError = (typeof LLM_ERRORS)[number]

export interface Usage {
  /** Input tokens that were neither read from nor written to the cache. */
  inputTokens: number
  cachedTokens: number
  cacheWriteTokens: number
  outputTokens: number
}

/** A failed call may still have been paid for. */
export type LlmReply =
  | { ok: true; text: string; usage: Usage }
  | { ok: false; error: LlmError; usage?: Usage }

export interface LlmClient {
  complete(request: LlmRequest): Promise<LlmReply>
}

/** What one call used, for the cost shown in settings. */
export interface CallUsage {
  role: LlmRole
  model: string
  usage: Usage
}

/** One call, never throwing, with what it used added to `spent`. */
export async function ask(client: LlmClient, request: LlmRequest, spent: CallUsage[]): Promise<LlmReply> {
  let reply: LlmReply
  try {
    reply = await client.complete(request)
  } catch {
    return { ok: false, error: 'network' }
  }
  if (reply.usage) spent.push({ role: request.role, model: request.model, usage: reply.usage })
  return reply
}

/** The reply as a plain object, or null. Structured output needs no repair (decision D1). */
export function parseObject(text: string): Record<string, unknown> | null {
  try {
    const value: unknown = JSON.parse(text)
    return typeof value === 'object' && value !== null && !Array.isArray(value)
      ? (value as Record<string, unknown>)
      : null
  } catch {
    return null
  }
}
