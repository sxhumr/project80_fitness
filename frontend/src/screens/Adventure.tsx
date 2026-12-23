import { useState, type SubmitEvent } from 'react'
import type { SessionDetail } from '@project80/shared'
import { errorMessage } from '../api/client'
import { useLogSession } from '../api/queries'
import { useReadOnly } from '../auth/RequireAuth'
import { DoneOnField, SessionShell, defaultDate, useAfterSave } from '../components/SessionShell'
import { Button, Field, Status } from '../components/ui'

export function Adventure() {
  return <SessionShell>{(d) => <AdventureForm d={d} />}</SessionShell>
}

const optionalNumber = (v: string) => (v === '' ? undefined : Number(v))

function AdventureForm({ d }: { d: SessionDetail }) {
  const readOnly = useReadOnly()
  const log = useLogSession(d.session.id)
  const afterSave = useAfterSave()
  const prev = d.session.log
  const [date, setDate] = useState(defaultDate(d))
  const [activity, setActivity] = useState(prev?.details?.activity ?? '')
  const [minutes, setMinutes] = useState(prev?.minutes?.toString() ?? '')
  const [km, setKm] = useState(prev?.km?.toString() ?? '')
  const [note, setNote] = useState(prev?.note ?? '')

  const submit = (e: SubmitEvent) => {
    e.preventDefault()
    log.mutate(
      {
        status: 'done',
        date,
        minutes: optionalNumber(minutes),
        km: optionalNumber(km),
        note: note || undefined,
        details: activity.trim() ? { activity: activity.trim() } : undefined,
      },
      { onSuccess: afterSave(d.session.id) },
    )
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-4">
      <p className="text-[16px] text-muted">
        A hike, a ride, a swim, a long walk with friends. Anything active outdoors counts.
      </p>
      <Field
        id="activity"
        label="Activity"
        placeholder="Hike"
        maxLength={80}
        value={activity}
        onChange={(e) => setActivity(e.target.value)}
      />
      <div className="flex gap-3">
        <Field
          id="minutes"
          className="flex-1"
          label="Minutes"
          type="number"
          inputMode="numeric"
          min={0}
          max={600}
          value={minutes}
          onChange={(e) => setMinutes(e.target.value)}
        />
        <Field
          id="km"
          className="flex-1"
          label="Distance (km)"
          type="number"
          inputMode="decimal"
          min={0}
          max={100}
          step={0.1}
          value={km}
          onChange={(e) => setKm(e.target.value)}
        />
      </div>
      <div>
        <label htmlFor="note" className="block text-[15px] font-semibold">
          Note
        </label>
        <textarea
          id="note"
          maxLength={500}
          rows={3}
          value={note}
          onChange={(e) => setNote(e.target.value)}
          className="mt-1 block w-full rounded-xl border-2 border-line p-3 text-[17px]"
        />
      </div>
      <DoneOnField d={d} value={date} onChange={setDate} />
      {log.error && <Status kind="error">{errorMessage(log.error)}</Status>}
      <Button type="submit" disabled={readOnly || !date} busy={log.isPending}>
        Log adventure
      </Button>
    </form>
  )
}
