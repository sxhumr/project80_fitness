import { useEffect, useRef, type ReactNode } from 'react'
import { errorMessage } from '../api/client'
import { Button, Status } from './ui'

/** Asks before something that affects another person. Mount it to open it. */
export function ConfirmDialog({
  title,
  children,
  confirmLabel,
  busy,
  error,
  onConfirm,
  onClose,
}: {
  title: string
  children: ReactNode
  confirmLabel: string
  busy: boolean
  error: unknown
  onConfirm: () => void
  onClose: () => void
}) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const dialog = ref.current
    if (dialog && !dialog.open) dialog.showModal()
  }, [])

  return (
    <dialog
      ref={ref}
      aria-labelledby="confirm-title"
      aria-describedby="confirm-body"
      onCancel={(e) => {
        e.preventDefault()
        onClose()
      }}
      className="m-auto w-[calc(100%-2.5rem)] max-w-[440px] rounded-[20px] bg-white p-5 text-ink backdrop:bg-ink/70"
    >
      <h2 id="confirm-title" className="font-display text-[28px] leading-tight font-bold wrap-anywhere">
        {title}
      </h2>
      <div id="confirm-body" className="mt-2 text-[16px]">
        {children}
      </div>
      {error !== null && error !== undefined && <Status kind="error">{errorMessage(error)}</Status>}
      <div className="mt-4 flex flex-col gap-2">
        <Button autoFocus busy={busy} onClick={onConfirm}>
          {confirmLabel}
        </Button>
        <Button variant="ghost" onClick={onClose}>
          Not now
        </Button>
      </div>
    </dialog>
  )
}
