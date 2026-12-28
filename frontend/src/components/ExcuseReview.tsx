import { MISS_REASONS, type ExcuseState, type SessionSummary } from '@project80/shared'
import { errorMessage } from '../api/client'
import { useAskAgain } from '../api/queries'
import { useReadOnly } from '../auth/RequireAuth'
import { formatLong } from '../lib/format'
import { Button, Card, Status } from './ui'

const STATE: Record<ExcuseState, { label: string; detail: string }> = {
  waiting: { label: 'Waiting for review', detail: 'Nothing is added to the pot while you wait.' },
  approved: { label: 'Approved: R0', detail: 'Your partner is with you on this one.' },
  declined: { label: 'Not this time: R100', detail: 'On to the next one. Every session is a fresh start.' },
  unreviewed: { label: 'Not reviewed: R0', detail: 'It closed without an answer, so nothing was added.' },
}

/** A missed workout after the check-in: what was said and, with a partner, where the review stands. */
export function ExcuseReview({ session }: { session: SessionSummary }) {
  const readOnly = useReadOnly()
  const ask = useAskAgain()
  const log = session.log
  if (!log?.reason) return null
  const { review } = log
  return (
    <Card>
      <p className="font-display text-[22px] leading-tight font-bold">{session.title}</p>
      <p className="mt-0.5 text-[15px] text-muted">
        {formatLong(session.date)} · {MISS_REASONS[log.reason].label}
      </p>
      {log.note && <p className="mt-2 text-[16px] wrap-anywhere">“{log.note}”</p>}
      {review && (
        <div className="mt-3 border-t border-line pt-3">
          <p className="font-semibold text-jacaranda">{STATE[review.state].label}</p>
          <p className="text-[15px] text-muted">
            {review.state === 'waiting' && review.round === 2
              ? 'Your partner is taking one more look. That answer is final.'
              : STATE[review.state].detail}
          </p>
          {review.canAskAgain && (
            <Button
              variant="ghost"
              className="mt-3 w-full"
              disabled={readOnly}
              busy={ask.isPending}
              onClick={() => ask.mutate(review.id)}
            >
              Ask for one more look
            </Button>
          )}
          {ask.error && <Status kind="error">{errorMessage(ask.error)}</Status>}
        </div>
      )}
    </Card>
  )
}
