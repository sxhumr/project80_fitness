import type { ReactNode } from 'react'
import { useNavigate, useParams } from 'react-router'
import type { SessionDetail, XpChange } from '@project80/shared'
import { errorMessage } from '../api/client'
import { useSession, useUndoLog } from '../api/queries'
import { useReadOnly } from '../auth/RequireAuth'
import { formatLong } from '../lib/format'
import { Button, Card, ErrorState, Field, H1, Loading, Page, Status, TopBar } from './ui'

/** Loads a session and frames its screen: title, what changed this week, and undo once it is logged. */
export function SessionShell({
  children,
  back = '/',
}: {
  children: (d: SessionDetail) => ReactNode
  back?: string
}) {
  const { id = '' } = useParams()
  const detail = useSession(id)
  const undo = useUndoLog()
  const readOnly = useReadOnly()

  if (detail.isPending)
    return (
      <Page>
        <TopBar back={back} />
        <Loading />
      </Page>
    )
  if (detail.isError)
    return (
      <Page>
        <TopBar back={back} />
        <ErrorState error={detail.error} onRetry={() => void detail.refetch()} />
      </Page>
    )

  const d = detail.data
  const { session } = d
  return (
    <Page>
      <TopBar back={back} backLabel="Close" label={`Week ${session.week}, level ${d.level}`} />
      <div className="flex flex-1 flex-col gap-4 px-5 pt-2 pb-8">
        <div>
          <H1>{session.title}</H1>
          <p className="mt-1 text-[15px] text-muted">
            Planned for {formatLong(session.date)}. Any day this week counts. +{session.xp} XP
          </p>
        </div>
        {d.adjustment && (
          <Card className="bg-lilac">
            <p className="text-[15px]">{d.adjustment}</p>
          </Card>
        )}
        {session.log?.status === 'done' && (
          <Card className="border-2 border-jacaranda">
            <p className="text-[16px]">
              <b>Logged</b> on {formatLong(session.log.date)}. Saving again replaces it, so it never pays
              twice.
            </p>
            <Button
              variant="danger"
              className="mt-3"
              disabled={readOnly}
              busy={undo.isPending}
              onClick={() => undo.mutate(session.id)}
            >
              Undo this session
            </Button>
            {undo.error && <Status kind="error">{errorMessage(undo.error)}</Status>}
          </Card>
        )}
        {session.state === 'missed' && (
          <Status kind="error">Marked as missed at the check-in. Undo the check-in to log it.</Status>
        )}
        {session.state === 'upcoming' || !d.allowedDates ? (
          <p className="text-[16px] text-muted">This week has not started yet.</p>
        ) : (
          session.state !== 'missed' && children(d)
        )}
      </div>
    </Page>
  )
}

/** The "done on" date. Defaults to the planned day, or today if that is still ahead. */
export function DoneOnField({
  d,
  value,
  onChange,
}: {
  d: SessionDetail
  value: string
  onChange: (v: string) => void
}) {
  const range = d.allowedDates
  return (
    <Field
      id="done-on"
      label="Done on"
      type="date"
      value={value}
      min={range?.min}
      max={range?.max}
      onChange={(e) => onChange(e.target.value)}
      hint="Any day of this week, up to today. Past days are fine."
      required
    />
  )
}

export function defaultDate(d: SessionDetail): string {
  const range = d.allowedDates
  if (d.session.log) return d.session.log.date
  if (!range) return d.session.date
  return d.session.date < range.max ? d.session.date : range.max
}

/**
 * After a save, show what it earned. The XP screen replaces the workout in history, so Back from it returns
 * to wherever the workout was opened (Campaign or Today) rather than to the finished form.
 */
export function useAfterSave() {
  const navigate = useNavigate()
  return (id: string) => (xp: XpChange) => void navigate(`/done/${id}`, { state: xp, replace: true })
}
