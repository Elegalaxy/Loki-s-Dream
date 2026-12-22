// The question asked before typed words that could kill (design decision D3).

import type { Snapshot } from '../store.ts'
import { DangerBadge, Dialog } from './shared.tsx'

interface Props {
  pending: NonNullable<Snapshot['pending']>
  onConfirm: () => void
  onCancel: () => void
}

export function ConfirmLethal({ pending, onConfirm, onCancel }: Props) {
  return (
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
  )
}
