import { useLocation, useParams } from 'react-router'
import { sessionById, type XpChange } from '@project80/shared'
import { errorMessage } from '../api/client'
import { useGameState, useUndoLog } from '../api/queries'
import { Shield } from '../art/Shield'
import { useReadOnly } from '../auth/RequireAuth'
import { Button, H1, Loading, Page, Status } from '../components/ui'
import { eventLabel } from '../lib/format'
import { useBack } from '../lib/useBack'

export function Done() {
  const { id = '' } = useParams()
  const xp = (useLocation().state as XpChange | null) ?? null
  const state = useGameState()
  const undo = useUndoLog()
  const readOnly = useReadOnly()
  const session = sessionById(id)
  const goBack = useBack('/')

  if (undo.isSuccess) {
    return (
      <Page className="gap-4 p-5">
        <H1>Undone</H1>
        <p className="text-[17px] text-muted">The session is no longer logged, and its XP is gone.</p>
        <Button onClick={goBack}>Continue</Button>
      </Page>
    )
  }

  const rankUp = xp?.rankUp ?? false
  const gained = xp?.gained ?? []
  return (
    <Page>
      {rankUp ? (
        <Shield label={`${xp?.rankAfter ?? ''} rank shield above the hills`} className="h-[300px] w-full" />
      ) : (
        <div className="h-6" />
      )}
      <div className="flex flex-1 flex-col gap-4 px-5 pb-8">
        <H1>
          {rankUp
            ? `You're ${/^[AEIOU]/.test(xp?.rankAfter ?? '') ? 'an' : 'a'} ${xp?.rankAfter ?? ''} now`
            : 'Mission logged'}
        </H1>
        {state.isPending ? (
          <Loading />
        ) : (
          state.data && (
            <p className="text-[17px] text-muted">
              {state.data.doneSessions} of {state.data.totalSessions} sessions behind you.
            </p>
          )
        )}
        {xp ? (
          <div className="rounded-[20px] border border-line p-4">
            {gained.length === 0 && (
              <p className="text-[16px]">
                No new XP: this session was already logged, so it does not pay twice.
              </p>
            )}
            <ul className="flex flex-col gap-2">
              {gained.map((e) => (
                <li key={e.id} className="flex justify-between text-[16px]">
                  <span>{eventLabel(e)}</span>
                  <b className="text-jacaranda">+{e.xp}</b>
                </li>
              ))}
            </ul>
            <div className="mt-3 flex justify-between border-t border-line pt-3 font-display text-[24px] font-bold">
              <span>Total XP</span>
              <span>{xp.after}</span>
            </div>
          </div>
        ) : (
          session && (
            <p className="text-[16px]">Your {session.kind === 'cardio' ? 'run' : 'session'} is saved.</p>
          )
        )}
        <Button className="mt-2" onClick={goBack}>
          Continue
        </Button>
        <Button
          variant="danger"
          disabled={readOnly || !session}
          busy={undo.isPending}
          onClick={() => undo.mutate(id)}
        >
          Undo this session
        </Button>
        {undo.error && <Status kind="error">{errorMessage(undo.error)}</Status>}
      </div>
    </Page>
  )
}
