import { useEffect, useRef } from 'react'
import { Link, useNavigate } from 'react-router'
import { errorMessage } from '../api/client'
import { useConsent } from '../api/queries'
import { Button, Status } from './ui'

/**
 * Asks for the cookie and data policy on the first sign-in, and again whenever the policy changes.
 * It is modal and Escape does not close it: the app needs an answer. Declining signs you out.
 */
export function ConsentDialog({ version }: { version: string }) {
  const ref = useRef<HTMLDialogElement>(null)
  const consent = useConsent()
  const navigate = useNavigate()

  useEffect(() => {
    const dialog = ref.current
    if (dialog && !dialog.open) dialog.showModal()
  }, [])

  const answer = (decision: 'accept' | 'decline') => {
    consent.mutate(
      { decision, version },
      {
        onSuccess: (res) => {
          if (res.signedOut) void navigate('/login', { replace: true, state: { declined: true } })
        },
      },
    )
  }

  return (
    <dialog
      ref={ref}
      aria-labelledby="consent-title"
      aria-describedby="consent-body"
      onCancel={(e) => e.preventDefault()}
      className="m-auto w-[calc(100%-2.5rem)] max-w-[440px] rounded-[20px] bg-white p-5 text-ink backdrop:bg-ink/70"
    >
      <h2 id="consent-title" className="font-display text-[28px] leading-tight font-bold">
        Cookies and your data
      </h2>
      <div id="consent-body" className="mt-2 flex flex-col gap-2 text-[16px]">
        <p>
          Project 80 uses one essential cookie to keep you signed in, and stores your training data in its
          database. No analytics, no ads, no tracking.
        </p>
        <p>
          There is a leaderboard, and you are not on it unless you choose to be. If you join, other signed-in
          users see your display name, status and XP. If you invite an accountability partner, they also see
          the workouts you miss and the reasons you give.
        </p>
        <p className="text-[15px] text-muted">
          The app cannot work without the cookie, so declining signs you out.
        </p>
      </div>
      {consent.error && <Status kind="error">{errorMessage(consent.error)}</Status>}
      <div className="mt-4 flex flex-col gap-2">
        <Button
          autoFocus
          busy={consent.isPending && consent.variables.decision === 'accept'}
          onClick={() => answer('accept')}
        >
          Accept
        </Button>
        <Link
          to="/privacy"
          className="inline-flex min-h-12 items-center justify-center rounded-2xl border-2 border-line px-5 text-[17px] font-bold text-jacaranda"
        >
          Read the policy
        </Link>
        <Button
          variant="ghost"
          busy={consent.isPending && consent.variables.decision === 'decline'}
          onClick={() => answer('decline')}
        >
          Decline and sign out
        </Button>
      </div>
    </dialog>
  )
}
