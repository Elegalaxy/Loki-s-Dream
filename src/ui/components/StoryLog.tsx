// The story so far, newest at the bottom. A box of fixed height that scrolls
// itself, so the page never moves.

import { useEffect, useRef } from 'react'
import type { ProseEntry } from '../../persist/save.ts'

export function StoryLog({ transcript }: { transcript: ProseEntry[] }) {
  const box = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (box.current) box.current.scrollTop = box.current.scrollHeight
  }, [transcript.length])
  return (
    <div className="panel story" ref={box} role="log" aria-label="Story" tabIndex={0}>
      {transcript.length === 0 && <p className="muted">Your story starts here. Choose what to do.</p>}
      {transcript.map((entry, index) => (
        <article key={entry.turn} className={index === transcript.length - 1 ? 'entry latest' : 'entry'}>
          <div className="hint">Turn {entry.turn}</div>
          <p>{entry.text}</p>
        </article>
      ))}
    </div>
  )
}
