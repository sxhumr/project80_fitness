import { useEffect, useRef, type ReactNode } from 'react'
import { useBlocker } from 'react-router'
import { Button } from '../components/ui'

/**
 * Asks before a form with unsaved changes is left, by Back, a link or closing the tab. Render `dialog` inside
 * the page, and wrap the navigation that follows a successful save in `leave` so it is not questioned.
 */
export function useUnsavedChanges(dirty: boolean): { dialog: ReactNode; leave: (go: () => void) => void } {
  const leaving = useRef(false)
  const blocker = useBlocker(
    ({ currentLocation, nextLocation }) =>
      dirty && !leaving.current && currentLocation.pathname !== nextLocation.pathname,
  )

  useEffect(() => {
    if (!dirty) return
    const warn = (e: BeforeUnloadEvent) => e.preventDefault()
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [dirty])

  return {
    leave: (go) => {
      leaving.current = true
      go()
    },
    dialog: blocker.state === 'blocked' && (
      <UnsavedDialog onStay={() => blocker.reset()} onLeave={() => blocker.proceed()} />
    ),
  }
}

function UnsavedDialog({ onStay, onLeave }: { onStay: () => void; onLeave: () => void }) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const dialog = ref.current
    if (dialog && !dialog.open) dialog.showModal()
  }, [])

  return (
    <dialog
      ref={ref}
      aria-labelledby="unsaved-title"
      aria-describedby="unsaved-body"
      onCancel={(e) => {
        e.preventDefault()
        onStay()
      }}
      className="m-auto w-[calc(100%-2.5rem)] max-w-[440px] rounded-[20px] bg-white p-5 text-ink backdrop:bg-ink/70"
    >
      <h2 id="unsaved-title" className="font-display text-[28px] leading-tight font-bold">
        Leave without saving?
      </h2>
      <p id="unsaved-body" className="mt-2 text-[16px]">
        Your changes on this page have not been saved.
      </p>
      <div className="mt-4 flex flex-col gap-2">
        <Button autoFocus variant="ink" onClick={onStay}>
          Keep editing
        </Button>
        <Button variant="danger" onClick={onLeave}>
          Leave without saving
        </Button>
      </div>
    </dialog>
  )
}
