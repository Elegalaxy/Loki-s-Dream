// The story so far, newest at the bottom. A box of fixed height that scrolls
// itself, so the page never moves. A turn whose prose is still coming says so;
// one that shows the plain account when prose was wanted says why.

import { useEffect, useRef } from 'react'
import type { PlainReason, ProseEntry } from '../../persist/save.ts'

const REASONS: Record<PlainReason, string> = {
  waiting: 'interrupted',
  rejected: 'story check failed',
  auth: 'key refused',
  credit: 'no credit',
  rateLimit: 'rate limit',
  network: 'no connection',
  timeout: 'too slow',
  refusal: 'declined',
  truncated: 'cut off',
  badOutput: 'unusable answer',
}

export function EntryText({ entry, writing }: { entry: ProseEntry; writing: readonly number[] }) {
  if (entry.plain === 'waiting' && writing.includes(entry.turn)) {
    return <p className="muted writing">… The narrator is writing.</p>
  }
  return (
    <>
      {entry.plain && <span className="badge muted">Plain text: {REASONS[entry.plain]}</span>}
      <p>{entry.text}</p>
    </>
  )
}

export function StoryLog({ transcript, writing = [] }: { transcript: ProseEntry[]; writing?: readonly number[] }) {
  const box = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (box.current) box.current.scrollTop = box.current.scrollHeight
  }, [transcript])
  return (
    <div className="panel story" ref={box} role="log" aria-label="Story" tabIndex={0}>
      {transcript.length === 0 && <p className="muted">Your story starts here. Choose what to do.</p>}
      {transcript.map((entry, index) => (
        <article key={entry.turn} className={index === transcript.length - 1 ? 'entry latest' : 'entry'}>
          <div className="hint">Turn {entry.turn}</div>
          <EntryText entry={entry} writing={writing} />
        </article>
      ))}
    </div>
  )
}
