// The story so far, newest at the bottom. A box of fixed height that scrolls
// itself. On a narrow screen it is sized to the screen, shows the newest entry
// from its start, and lets the opening lie open on the page. A turn whose prose
// is still coming says so; one that shows the plain account when prose was
// wanted says why.

import { useEffect, useRef } from 'react'
import type { PlainReason, ProseEntry } from '../../persist/save.ts'
import { isNarrow } from '../narrow.ts'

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

interface Props {
  /** The authored passage the story starts with. */
  opening: string
  transcript: ProseEntry[]
  writing?: readonly number[]
}

export function StoryLog({ opening, transcript, writing = [] }: Props) {
  const box = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const element = box.current
    if (!element) return
    // Before the first turn the opening is read from its start.
    if (transcript.length === 0) element.scrollTop = 0
    else if (isNarrow()) {
      element.scrollTop += element.lastElementChild!.getBoundingClientRect().top - element.getBoundingClientRect().top
    } else element.scrollTop = element.scrollHeight
  }, [transcript])
  return (
    <div className={transcript.length === 0 ? 'panel story unread' : 'panel story'} ref={box} role="log" aria-label="Story" tabIndex={0}>
      <article className={transcript.length === 0 ? 'entry latest' : 'entry'}>
        <p>{opening}</p>
      </article>
      {transcript.map((entry, index) => (
        <article key={entry.turn} className={index === transcript.length - 1 ? 'entry latest' : 'entry'}>
          <div className="hint">Turn {entry.turn}</div>
          <EntryText entry={entry} writing={writing} />
        </article>
      ))}
    </div>
  )
}
