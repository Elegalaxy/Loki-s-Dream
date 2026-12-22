// The one message about the model not answering. The game goes on without it.

import type { LlmError } from '../../llm/client.ts'
import { LLM_PROBLEMS } from '../names.ts'

export function LlmStatus({ problem, off }: { problem: LlmError | null; off: boolean }) {
  return (
    <p className="llm-status" role="status">
      {problem !== null &&
        `⚠ ${LLM_PROBLEMS[problem]} ${off ? 'The built-in text is used until the key is changed or passes a test in Settings.' : 'The built-in text is used for now.'}`}
    </p>
  )
}
