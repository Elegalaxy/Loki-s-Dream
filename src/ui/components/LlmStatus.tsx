// The one message about the model not answering. The game goes on without it.
// It lies over the page, so it can be put away; each turn still says why it
// shows plain text.

import { useState } from 'react'
import type { LlmError } from '../../llm/client.ts'
import { LLM_PROBLEMS } from '../names.ts'

export function LlmStatus({ problem, off }: { problem: LlmError | null; off: boolean }) {
  const [dismissed, setDismissed] = useState<LlmError | null>(null)
  // Once the problem clears, the same one is news again.
  if (problem === null && dismissed !== null) setDismissed(null)
  return (
    <div className="llm-status" role="status">
      {problem !== null && problem !== dismissed && (
        <>
          <span>
            ⚠ {LLM_PROBLEMS[problem]} {off ? 'The built-in text is used until the key is changed or passes a test in Settings.' : 'The built-in text is used for now.'}
          </span>
          <button type="button" onClick={() => setDismissed(problem)}>Dismiss</button>
        </>
      )}
    </div>
  )
}
