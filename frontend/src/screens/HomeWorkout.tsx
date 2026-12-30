import { useState, type SubmitEvent } from 'react'
import { isYoga, type SessionDetail } from '@project80/shared'
import { errorMessage } from '../api/client'
import { useLogSession } from '../api/queries'
import { useReadOnly } from '../auth/RequireAuth'
import { DoneOnField, SessionShell, defaultDate, useAfterSave } from '../components/SessionShell'
import { Button, Card, Status } from '../components/ui'

export function HomeWorkout() {
  return <SessionShell>{(d) => <Circuit d={d} />}</SessionShell>
}

function Circuit({ d }: { d: SessionDetail }) {
  const readOnly = useReadOnly()
  const log = useLogSession(d.session.id)
  const afterSave = useAfterSave()
  const [date, setDate] = useState(defaultDate(d))
  const [ticked, setTicked] = useState<Set<string>>(new Set())
  const yoga = isYoga(d.session.kind)
  const names = d.exercises.map((e) => e.name)
  const key = (round: number, name: string) => `${round}:${name}`
  const roundsDone = Array.from({ length: d.rounds }, (_, r) => r + 1).filter((r) =>
    names.every((n) => ticked.has(key(r, n))),
  ).length

  const toggle = (k: string) =>
    setTicked((s) => {
      const next = new Set(s)
      if (next.has(k)) next.delete(k)
      else next.add(k)
      return next
    })

  const submit = (e: SubmitEvent) => {
    e.preventDefault()
    log.mutate(
      { status: 'done', date, details: { rounds: roundsDone } },
      { onSuccess: afterSave(d.session.id) },
    )
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-4">
      <p className="text-[16px] text-muted">
        {yoga
          ? `${d.rounds === 1 ? 'Once through, slowly.' : `${d.rounds} rounds, slowly.`} Tick each pose as you go. Breathe through your nose, and ease out of anything that hurts.`
          : `${d.rounds} rounds of the circuit. Tick each move as you go. Rest a minute between rounds.`}
      </p>
      {Array.from({ length: d.rounds }, (_, i) => i + 1).map((round) => (
        <Card key={round}>
          <fieldset>
            <legend className="font-display text-[22px] font-bold">Round {round}</legend>
            <ul className="mt-2 flex flex-col">
              {names.map((name) => {
                const k = key(round, name)
                return (
                  <li key={k}>
                    <label className="flex min-h-12 cursor-pointer items-center gap-3 text-[16px]">
                      <input
                        type="checkbox"
                        className="h-6 w-6 accent-jacaranda"
                        checked={ticked.has(k)}
                        onChange={() => toggle(k)}
                      />
                      {name}
                    </label>
                  </li>
                )
              })}
            </ul>
          </fieldset>
        </Card>
      ))}
      <p className="text-[15px] font-semibold" aria-live="polite">
        {roundsDone} of {d.rounds} rounds complete
      </p>
      <DoneOnField d={d} value={date} onChange={setDate} />
      {log.error && <Status kind="error">{errorMessage(log.error)}</Status>}
      <Button type="submit" disabled={readOnly || !date} busy={log.isPending}>
        {yoga ? 'Finish yoga' : 'Finish workout'}
      </Button>
    </form>
  )
}
