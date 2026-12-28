// The playtest report in settings: the numbers as rows and tables, a copy of
// them as plain text, and a reset that asks first.

import { useState } from 'react'
import type { ModelService, ModelSnapshot } from '../modelService.ts'
import { dollars, percent, reportText, seconds, summarize, whole } from '../playtestReport.ts'
import { Dialog } from './shared.tsx'

type Role = ReturnType<typeof summarize>['roles'][number]

const ROWS: { label: string; value: (role: Role) => string }[] = [
  { label: 'Calls', value: (role) => whole(role.calls) },
  { label: 'In', value: (role) => whole(role.tokens.inputTokens) },
  { label: 'Out', value: (role) => whole(role.tokens.outputTokens) },
  { label: 'Cache read', value: (role) => whole(role.tokens.cachedTokens) },
  { label: 'Cache write', value: (role) => whole(role.tokens.cacheWriteTokens) },
  { label: 'Hit rate', value: (role) => percent(role.hitRate) },
  { label: 'Cost', value: (role) => dollars(role.cost) },
  { label: 'Median', value: (role) => seconds(role.medianMs) },
  { label: 'Worst', value: (role) => seconds(role.worstMs) },
]

function Counts({ title, found }: { title: string; found: Record<string, number> }) {
  const all = Object.entries(found)
  return (
    <table className="usage">
      <thead>
        <tr>
          <th scope="col">{title}</th>
          <th scope="col">Times</th>
        </tr>
      </thead>
      <tbody>
        {all.length === 0 ? (
          <tr>
            <th scope="row">None</th>
            <td>0</td>
          </tr>
        ) : (
          all.map(([name, times]) => (
            <tr key={name}>
              <th scope="row">{name}</th>
              <td>{whole(times)}</td>
            </tr>
          ))
        )}
      </tbody>
    </table>
  )
}

export function PlaytestPanel({ service, snapshot }: { service: ModelService; snapshot: ModelSnapshot }) {
  const { playtest, usage, narrator } = snapshot
  const found = summarize(playtest)
  const [asking, setAsking] = useState(false)
  const [copied, setCopied] = useState<'done' | 'failed' | null>(null)
  const text = (): string => reportText(playtest, usage, narrator)
  const copy = async (): Promise<void> => {
    try {
      await navigator.clipboard.writeText(text())
      setCopied('done')
    } catch {
      setCopied('failed')
    }
  }

  return (
    <section className="panel" aria-labelledby="playtest-title">
      <h2 id="playtest-title">Playtest report</h2>
      {found.empty ? (
        <p className="muted">Nothing recorded yet. Take a turn with a saved key and its numbers show here.</p>
      ) : (
        <>
          <dl className="rows">
            <div><dt>Turns with a model</dt><dd>{whole(playtest.turns)}</dd></div>
            <div><dt>Cache hit rate</dt><dd>{percent(found.hitRate)}</dd></div>
            <div><dt>Estimated cost</dt><dd>{dollars(found.cost)}</dd></div>
            <div><dt>Cost per turn</dt><dd>{found.costPerTurn === null ? '–' : dollars(found.costPerTurn)}</dd></div>
            <div><dt>Median response</dt><dd>{seconds(found.medianMs)}</dd></div>
            <div><dt>Worst response</dt><dd>{seconds(found.worstMs)}</dd></div>
          </dl>
          <table className="usage">
            <thead>
              <tr>
                <th scope="col">By role</th>
                {found.roles.map((role) => <th scope="col" key={role.name}>{role.name}</th>)}
              </tr>
            </thead>
            <tbody>
              {ROWS.map((row) => (
                <tr key={row.label}>
                  <th scope="row">{row.label}</th>
                  {found.roles.map((role) => <td key={role.name}>{row.value(role)}</td>)}
                </tr>
              ))}
            </tbody>
          </table>
          <h3>Story check</h3>
          <dl className="rows">
            <div><dt>Turns with a rejection</dt><dd>{whole(playtest.rejectedTurns)}</dd></div>
            <div><dt>Passed on retry</dt><dd>{whole(playtest.retried)}</dd></div>
            <div><dt>Plain line: rejected</dt><dd>{whole(playtest.plainRejected)}</dd></div>
            <div><dt>Plain line: call failed</dt><dd>{whole(playtest.plainError)}</dd></div>
            <div><dt>Second check failed</dt><dd>{whole(playtest.checkFailed)}</dd></div>
          </dl>
          <Counts title="Rejection reason" found={playtest.violations} />
          <Counts title="API error" found={playtest.errors} />
        </>
      )}
      <div className="key-actions">
        <button type="button" className="primary" disabled={found.empty} onClick={() => void copy()}>
          Copy report
        </button>
        <button type="button" className="destructive" disabled={found.empty && Object.keys(usage).length === 0} onClick={() => setAsking(true)}>
          Reset
        </button>
      </div>
      <p className="key-status" role="status">
        {copied === 'done' && <span className="tone-good">✓ Copied.</span>}
        {copied === 'failed' && <span className="tone-bad">⚠ The browser would not copy. Select the text below.</span>}
      </p>
      {copied === 'failed' && <textarea className="report-text" readOnly rows={12} aria-label="Report text" value={text()} />}
      <p className="hint">
        The copy includes what you typed or chose on your last turns. It never includes your key.
      </p>

      {asking && (
        <Dialog title="Reset the numbers?" onClose={() => setAsking(false)}>
          <p>The token count and the playtest report are erased. Your key, settings and games stay.</p>
          <div className="actions">
            <button type="button" autoFocus onClick={() => setAsking(false)}>Keep them</button>
            <button
              type="button"
              className="destructive"
              onClick={() => {
                setAsking(false)
                setCopied(null)
                service.resetReport()
              }}
            >
              Reset
            </button>
          </div>
        </Dialog>
      )}
    </section>
  )
}
