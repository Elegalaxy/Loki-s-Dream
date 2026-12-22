// Small pieces used by several panels: the danger badge and the modal dialog.

import { useEffect, useRef, type ReactNode } from 'react'
import type { Danger } from '../../sim/types.ts'

const DANGER: Record<Danger, { icon: string; text: string }> = {
  normal: { icon: '●', text: 'Normal' },
  risky: { icon: '▲', text: 'Risky' },
  lethal: { icon: '✖', text: 'Lethal' },
  catastrophic: { icon: '✖✖', text: 'Catastrophic' },
}

export function DangerBadge({ danger }: { danger: Danger }) {
  return (
    <span className={`badge danger-${danger}`}>
      <span aria-hidden="true">{DANGER[danger].icon}</span> {DANGER[danger].text}
    </span>
  )
}

/** A native modal, so focus is kept inside and Escape closes it. */
export function Dialog({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const dialog = ref.current
    if (dialog && !dialog.open) dialog.showModal()
  }, [])
  return (
    <dialog
      ref={ref}
      aria-label={title}
      onCancel={(event) => {
        event.preventDefault()
        onClose()
      }}
    >
      <h2>{title}</h2>
      {children}
    </dialog>
  )
}
