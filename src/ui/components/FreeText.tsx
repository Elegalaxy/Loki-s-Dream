// Saying what you do in your own words, and the reason the last action did
// nothing. Enter sends. While the words are being read they stay in the box and
// the button stops the wait.

import { useState, type FormEvent } from 'react'
import { TEXT_LIMIT } from '../store.ts'

interface Props {
  /** A place that can be walked to from here, shown as the example. */
  example: string | null
  notice: string | null
  /** The words being read, or null. */
  reading: string | null
  onSend: (text: string) => void
  onStop: () => void
}

export function FreeText({ example, notice, reading, onSend, onStop }: Props) {
  const [text, setText] = useState('')
  const submit = (event: FormEvent): void => {
    event.preventDefault()
    if (reading !== null || text.trim() === '') return
    onSend(text)
    setText('')
  }
  return (
    <form className="free" onSubmit={submit}>
      <label htmlFor="free-text">Or say what you do</label>
      <div className="free-row">
        <input
          id="free-text"
          value={reading ?? text}
          readOnly={reading !== null}
          maxLength={TEXT_LIMIT}
          autoComplete="off"
          enterKeyHint="send"
          placeholder={example === null ? 'Say what you do' : `Say what you do: go to ${example}`}
          onChange={(event) => setText(event.target.value)}
        />
        {reading === null ? (
          <button key="send" type="submit" disabled={text.trim() === ''}>Send</button>
        ) : (
          <button
            key="stop"
            type="button"
            onClick={() => {
              setText(reading)
              onStop()
            }}
          >
            Cancel
          </button>
        )}
      </div>
      <p className={reading === null ? 'notice' : 'notice reading'} role="status">
        {reading !== null && '… Reading what you wrote. Choices wait until it is read.'}
        {reading === null && notice !== null && (
          <>
            <span aria-hidden="true">⚠</span> Nothing happened: {notice}. No turn passed.
          </>
        )}
      </p>
    </form>
  )
}
