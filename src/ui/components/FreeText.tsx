// Saying what you do in your own words, the reason the last action did nothing,
// and the question asked before words that could kill. Enter sends.

import { useState, type FormEvent } from 'react'
import { TEXT_LIMIT, type Snapshot } from '../store.ts'
import { DangerBadge, Dialog } from './shared.tsx'

interface Props {
  notice: string | null
  pending: Snapshot['pending']
  onSend: (text: string) => void
  onConfirm: () => void
  onCancel: () => void
}

export function FreeText({ notice, pending, onSend, onConfirm, onCancel }: Props) {
  const [text, setText] = useState('')
  const submit = (event: FormEvent): void => {
    event.preventDefault()
    if (text.trim() === '') return
    onSend(text)
    setText('')
  }
  return (
    <form className="free" onSubmit={submit}>
      <label htmlFor="free-text">Or say what you do</label>
      <div className="free-row">
        <input
          id="free-text"
          value={text}
          maxLength={TEXT_LIMIT}
          autoComplete="off"
          enterKeyHint="send"
          placeholder="attack the crab, go to the hall"
          onChange={(event) => setText(event.target.value)}
        />
        <button type="submit" disabled={text.trim() === ''}>Send</button>
      </div>
      <p className="notice" role="status">
        {notice !== null && (
          <>
            <span aria-hidden="true">⚠</span> Nothing happened: {notice}. No turn passed.
          </>
        )}
      </p>
      {pending && (
        <Dialog title="This could kill you" onClose={onCancel}>
          <dl className="rows">
            <div><dt>Danger</dt><dd><DangerBadge danger={pending.danger} /></dd></div>
            <div><dt>Chance</dt><dd>{pending.chance}%</dd></div>
          </dl>
          <div className="actions">
            <button type="button" autoFocus onClick={onCancel}>Step back</button>
            <button type="button" className="destructive" onClick={onConfirm}>Do it anyway</button>
          </div>
        </Dialog>
      )}
    </form>
  )
}
