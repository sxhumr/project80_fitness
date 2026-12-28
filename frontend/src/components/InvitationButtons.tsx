import { errorMessage } from '../api/client'
import { useAnswerInvitation } from '../api/queries'
import { useReadOnly } from '../auth/RequireAuth'
import { Button, Status } from './ui'

/** Accept or decline an invitation to review someone's missed workouts. */
export function InvitationButtons({ id, name }: { id: string; name: string }) {
  const readOnly = useReadOnly()
  const answer = useAnswerInvitation()
  return (
    <div className="mt-3">
      <p className="text-[15px] text-muted">
        You would review the reasons for their missed workouts. They see your display name.
      </p>
      <div className="mt-3 grid grid-cols-2 gap-2">
        <Button
          aria-label={`Accept ${name}'s invitation`}
          disabled={readOnly || answer.isPending}
          onClick={() => answer.mutate({ id, answer: 'accept' })}
        >
          Accept
        </Button>
        <Button
          variant="ghost"
          aria-label={`Decline ${name}'s invitation`}
          disabled={readOnly || answer.isPending}
          onClick={() => answer.mutate({ id, answer: 'decline' })}
        >
          Decline
        </Button>
      </div>
      {answer.error && <Status kind="error">{errorMessage(answer.error)}</Status>}
    </div>
  )
}
