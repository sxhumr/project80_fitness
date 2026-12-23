import { Handoff } from '../components/motion/Handoff'
import { BaselineSkeleton } from '../components/skeletons'
import { useState, type SubmitEvent } from 'react'
import { useNavigate } from 'react-router'
import { START, type Baseline as BaselineValues } from '@project80/shared'
import { errorMessage } from '../api/client'
import { useGameState, useProgress, useSaveBaseline } from '../api/queries'
import { useReadOnly } from '../auth/RequireAuth'
import { Button, Field, H1, Page, Status, TopBar } from '../components/ui'

export function Baseline() {
  const progress = useProgress()
  const state = useGameState()
  return (
    <Page>
      <TopBar />
      <Handoff
        data={
          progress.data && state.data
            ? { baseline: progress.data.baseline, today: state.data.today }
            : undefined
        }
        error={progress.error ?? state.error}
        onRetry={() => void Promise.all([progress.refetch(), state.refetch()])}
        skeleton={<BaselineSkeleton />}
        label="your baseline"
      >
        {(d) => <BaselineForm existing={d.baseline} today={d.today} />}
      </Handoff>
    </Page>
  )
}

function BaselineForm({
  existing,
  today,
}: {
  existing: (BaselineValues & { date?: string }) | null
  today: string
}) {
  const readOnly = useReadOnly()
  const save = useSaveBaseline()
  const navigate = useNavigate()
  const [date, setDate] = useState(existing?.date ?? START)
  const [v, setV] = useState({
    weight: existing?.weight.toString() ?? '',
    waist: existing?.waist.toString() ?? '',
    plank: existing?.plank.toString() ?? '',
    pushUps: existing?.pushUps.toString() ?? '',
  })
  const set = (k: keyof typeof v) => (e: { target: { value: string } }) =>
    setV((s) => ({ ...s, [k]: e.target.value }))
  const complete = Object.values(v).every((x) => x !== '')

  const submit = (e: SubmitEvent) => {
    e.preventDefault()
    save.mutate(
      {
        date,
        weight: Number(v.weight),
        waist: Number(v.waist),
        plank: Number(v.plank),
        pushUps: Number(v.pushUps),
      },
      { onSuccess: () => void navigate('/') },
    )
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-4 px-5 pt-2 pb-8">
      <H1>Baseline</H1>
      <p className="text-[16px] text-muted">
        Measured on day 1. It earns no XP, but every record and the final boss are measured against it.
      </p>
      <Field
        id="date"
        label="Measured on"
        type="date"
        min={START}
        max={today}
        value={date}
        onChange={(e) => setDate(e.target.value)}
      />
      <div className="grid grid-cols-2 gap-3">
        <Field
          id="weight"
          label="Weight (kg)"
          type="number"
          inputMode="decimal"
          min={30}
          max={300}
          step={0.1}
          value={v.weight}
          onChange={set('weight')}
          required
        />
        <Field
          id="waist"
          label="Waist (cm)"
          type="number"
          inputMode="decimal"
          min={40}
          max={250}
          step={0.5}
          value={v.waist}
          onChange={set('waist')}
          required
        />
        <Field
          id="plank"
          label="Plank (seconds)"
          type="number"
          inputMode="numeric"
          min={0}
          max={3600}
          value={v.plank}
          onChange={set('plank')}
          required
        />
        <Field
          id="pushups"
          label="Push-ups"
          type="number"
          inputMode="numeric"
          min={0}
          max={500}
          value={v.pushUps}
          onChange={set('pushUps')}
          required
        />
      </div>
      {save.error && <Status kind="error">{errorMessage(save.error)}</Status>}
      <Button type="submit" disabled={readOnly || !complete} busy={save.isPending}>
        Save baseline
      </Button>
    </form>
  )
}
