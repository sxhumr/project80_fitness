import { useState, type SubmitEvent } from 'react'
import { PLANK_EXERCISE, type SessionDetail, type SetEntry } from '@project80/shared'
import { errorMessage } from '../api/client'
import { useLogSession } from '../api/queries'
import { useReadOnly } from '../auth/RequireAuth'
import { DoneOnField, SessionShell, defaultDate, useAfterSave } from '../components/SessionShell'
import { Button, Card, Status } from '../components/ui'

export function Strength() {
  return <SessionShell>{(d) => <StrengthForm d={d} />}</SessionShell>
}

type Row = { kg: string; reps: string }

function initialRows(d: SessionDetail, exercise: string, last: SetEntry[]): Row[] {
  const logged = d.session.log?.sets?.filter((s) => s.exercise === exercise)
  const source = logged?.length ? logged : []
  const count = Math.max(d.sets, source.length)
  return Array.from({ length: count }, (_, i) => {
    const s = source[i]
    if (s) return { kg: String(s.kg), reps: String(s.reps) }
    return { kg: last[0] ? String(last[0].kg) : '', reps: '' }
  })
}

function adviceText(exercise: string, last: SetEntry[], addWeight: boolean): string {
  const [first] = last
  if (!first) return 'First time: this sets your baseline.'
  const summary =
    exercise === PLANK_EXERCISE
      ? last.map((s) => `${s.reps} s`).join(', ')
      : `${first.kg} kg × ${last.map((s) => s.reps).join(', ')}`
  return addWeight
    ? `Last time ${summary}. Every set reached 12: try the next weight up.`
    : `Last time ${summary}. Keep the weight.`
}

function StrengthForm({ d }: { d: SessionDetail }) {
  const readOnly = useReadOnly()
  const log = useLogSession(d.session.id)
  const afterSave = useAfterSave()
  const [date, setDate] = useState(defaultDate(d))
  const [rows, setRows] = useState<Record<string, Row[]>>(() =>
    Object.fromEntries(d.exercises.map((e) => [e.name, initialRows(d, e.name, e.advice.lastSets)])),
  )

  const setCell = (exercise: string, i: number, key: keyof Row, value: string) =>
    setRows((r) => ({
      ...r,
      [exercise]: (r[exercise] ?? []).map((row, j) => (j === i ? { ...row, [key]: value } : row)),
    }))

  const sets: SetEntry[] = Object.entries(rows).flatMap(([exercise, list]) =>
    list
      .filter((r) => r.reps !== '' && Number(r.reps) > 0)
      .map((r) => ({
        exercise,
        kg: exercise === PLANK_EXERCISE ? 0 : Number(r.kg || 0),
        reps: Number(r.reps),
      })),
  )

  const submit = (e: SubmitEvent) => {
    e.preventDefault()
    log.mutate({ status: 'done', date, sets }, { onSuccess: afterSave(d.session.id) })
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-4">
      <p className="text-[15px] text-muted">
        {d.sets} sets of 10 to 12 reps each. Fill in what you did; leave a set empty to skip it.
      </p>
      {d.exercises.map(({ name, advice }) => {
        const plank = name === PLANK_EXERCISE
        return (
          <Card key={name}>
            <h2 className="font-display text-[24px] font-bold">{name}</h2>
            <p
              className={`mt-0.5 text-[14px] ${advice.addWeight ? 'font-semibold text-jacaranda' : 'text-muted'}`}
            >
              {adviceText(name, advice.lastSets, advice.addWeight)}
            </p>
            <div className="mt-3 flex flex-col gap-2">
              {(rows[name] ?? []).map((row, i) => (
                <fieldset key={i} className="flex items-end gap-2">
                  <legend className="sr-only">
                    {name}, set {i + 1}
                  </legend>
                  <span className="w-12 pb-3 text-[15px] font-semibold text-muted">Set {i + 1}</span>
                  {!plank && (
                    <label className="flex-1 text-[14px] font-semibold">
                      kg
                      <input
                        type="number"
                        inputMode="decimal"
                        min={0}
                        max={400}
                        step={0.5}
                        value={row.kg}
                        onChange={(e) => setCell(name, i, 'kg', e.target.value)}
                        className="mt-1 block min-h-12 w-full rounded-xl border-2 border-line px-3 text-[17px]"
                      />
                    </label>
                  )}
                  <label className="flex-1 text-[14px] font-semibold">
                    {plank ? 'seconds' : 'reps'}
                    <input
                      type="number"
                      inputMode="numeric"
                      min={0}
                      max={plank ? 3600 : 100}
                      value={row.reps}
                      onChange={(e) => setCell(name, i, 'reps', e.target.value)}
                      className="mt-1 block min-h-12 w-full rounded-xl border-2 border-line px-3 text-[17px]"
                    />
                  </label>
                </fieldset>
              ))}
            </div>
          </Card>
        )
      })}
      <DoneOnField d={d} value={date} onChange={setDate} />
      {log.error && <Status kind="error">{errorMessage(log.error)}</Status>}
      <Button type="submit" disabled={readOnly || !date} busy={log.isPending}>
        {sets.length ? `Log ${sets.length} sets` : 'Mark done without sets'}
      </Button>
    </form>
  )
}
