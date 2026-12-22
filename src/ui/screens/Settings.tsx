// The player's key, the narrator model and what has been used. The key field is
// masked and never filled from storage, so a saved key is not on the page.

import { useState, useSyncExternalStore, type FormEvent } from 'react'
import { NARRATOR_MODELS, PRICES_CHECKED, type ModelInfo } from '../../llm/models.ts'
import type { TokenTotals } from '../../persist/settings.ts'
import { Dialog } from '../components/shared.tsx'
import type { ModelService, ModelSnapshot } from '../modelService.ts'
import { LLM_PROBLEMS } from '../names.ts'

const number = new Intl.NumberFormat('en-US')

const costOf = ({ price }: ModelInfo, used: TokenTotals): number =>
  (used.inputTokens * price.input +
    used.cachedTokens * price.cachedInput +
    used.cacheWriteTokens * price.cacheWrite +
    used.outputTokens * price.output) /
  1_000_000

const dollars = (amount: number): string => `$${amount.toFixed(amount < 1 ? 4 : 2)}`

function keyLine(status: ModelSnapshot['keyStatus']) {
  if (status === null) return null
  switch (status.kind) {
    case 'saved': return <span className="tone-good">✓ Saved.</span>
    case 'removed': return <span className="tone-good">✓ Removed from this browser.</span>
    case 'testing': return <span className="muted">… Testing.</span>
    case 'works': return <span className="tone-good">✓ The key works.</span>
    case 'refused': return <span className="tone-bad">⚠ {status.reason}</span>
    case 'failed': return <span className="tone-bad">⚠ {LLM_PROBLEMS[status.error]}</span>
  }
}

export function Settings({ service, onBack }: { service: ModelService; onBack: () => void }) {
  const { hasKey, narrator, usage, keyStatus } = useSyncExternalStore(service.subscribe, service.getSnapshot, service.getSnapshot)
  const [draft, setDraft] = useState('')
  const [asking, setAsking] = useState(false)
  const save = (event: FormEvent): void => {
    event.preventDefault()
    if (draft.trim() !== '' && service.saveKey(draft)) setDraft('')
  }
  const used = NARRATOR_MODELS.filter((model) => usage[model.id as keyof typeof usage])
  const total = used.reduce((sum, model) => sum + costOf(model, usage[model.id as keyof typeof usage]!), 0)

  return (
    <main className="start settings">
      <header className="settings-head">
        <h1>Settings</h1>
        <button type="button" onClick={onBack}>Back</button>
      </header>

      <section className="panel" aria-labelledby="key-title">
        <h2 id="key-title">Claude API key</h2>
        <dl className="rows">
          <div><dt>Status</dt><dd>{hasKey ? '✓ Key saved' : '– No key'}</dd></div>
          <div><dt>Story text</dt><dd>{hasKey ? 'Written by Claude' : 'Built-in'}</dd></div>
        </dl>
        <form className="free" onSubmit={save}>
          <label htmlFor="api-key">{hasKey ? 'Replace the key' : 'Enter your key'}</label>
          <div className="free-row">
            <input
              id="api-key"
              type="password"
              autoComplete="off"
              spellCheck={false}
              value={draft}
              onChange={(event) => setDraft(event.target.value)}
            />
            <button type="submit" className="primary" disabled={draft.trim() === ''}>Save</button>
          </div>
        </form>
        <div className="key-actions">
          <button type="button" disabled={!hasKey || keyStatus?.kind === 'testing'} onClick={() => void service.test()}>
            Test
          </button>
          <button type="button" className="destructive" disabled={!hasKey} onClick={() => setAsking(true)}>
            Remove
          </button>
        </div>
        <p className="key-status" role="status">{keyLine(keyStatus)}</p>
        <p className="hint">
          {hasKey ? 'Test makes one very small paid call.' : 'Save a key to test or remove it.'} Use a key limited to one
          workspace, with a spend limit and an expiry. It is kept in this browser only and sent only to Anthropic, and
          anyone who can use this browser can read it.
        </p>
      </section>

      <section className="panel" aria-labelledby="narrator-title">
        <h2 id="narrator-title">Narrator</h2>
        <ul className="models" role="radiogroup" aria-labelledby="narrator-title">
          {NARRATOR_MODELS.map((model) => (
            <li key={model.id}>
              <label>
                <input
                  type="radio"
                  name="narrator"
                  checked={narrator === model.id}
                  onChange={() => service.setNarrator(model.id as typeof narrator)}
                />
                <span className="model-name">{model.name}</span>
                <span className="muted">${model.price.input} in · ${model.price.output} out per million</span>
                <span className="muted">about ${model.perTurn} a turn</span>
              </label>
            </li>
          ))}
        </ul>
        <p className="hint">Prices checked {PRICES_CHECKED}. The cost of a turn is an estimate, not measured.</p>
      </section>

      <section className="panel" aria-labelledby="usage-title">
        <h2 id="usage-title">Tokens used in this browser</h2>
        {used.length === 0 ? (
          <p className="muted">No calls yet.</p>
        ) : (
          <table className="usage">
            <thead>
              <tr>
                <th scope="col">Model</th>
                <th scope="col">In</th>
                <th scope="col">Cached</th>
                <th scope="col">Out</th>
                <th scope="col">Cost</th>
              </tr>
            </thead>
            <tbody>
              {used.map((model) => {
                const tokens = usage[model.id as keyof typeof usage]!
                return (
                  <tr key={model.id}>
                    <th scope="row">{model.name}</th>
                    <td>{number.format(tokens.inputTokens + tokens.cacheWriteTokens)}</td>
                    <td>{number.format(tokens.cachedTokens)}</td>
                    <td>{number.format(tokens.outputTokens)}</td>
                    <td>{dollars(costOf(model, tokens))}</td>
                  </tr>
                )
              })}
            </tbody>
            <tfoot>
              <tr>
                <th scope="row" colSpan={4}>Estimated total</th>
                <td>{dollars(total)}</td>
              </tr>
            </tfoot>
          </table>
        )}
      </section>

      {asking && (
        <Dialog title="Remove the key?" onClose={() => setAsking(false)}>
          <p>The key is erased from this browser. The game goes on with its built-in text.</p>
          <div className="actions">
            <button type="button" autoFocus onClick={() => setAsking(false)}>Keep it</button>
            <button
              type="button"
              className="destructive"
              onClick={() => {
                setAsking(false)
                service.removeKey()
              }}
            >
              Remove
            </button>
          </div>
        </Dialog>
      )}
    </main>
  )
}
