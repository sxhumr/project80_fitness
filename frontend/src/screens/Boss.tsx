import { Handoff } from '../components/motion/Handoff'
import { BossSkeleton } from '../components/skeletons'
import { useEffect, useState, type SubmitEvent, type ReactNode } from 'react'
import { useParams } from 'react-router'
import type { BossAttempt, BossDetail, BossResult, Week } from '@project80/shared'
import { errorMessage } from '../api/client'
import { useBoss, useFightBoss, useUndoBoss } from '../api/queries'
import { useReadOnly } from '../auth/RequireAuth'
import { Button, Field, Page, Status, TopBar } from '../components/ui'
import { parseWeek } from '../lib/params'
import { NotFound } from './NotFound'

export function Boss() {
  const week = parseWeek(useParams().week)
  if (!week) return <NotFound />
  return <BossScreen week={week} />
}

function BossScreen({ week }: { week: Week }) {
  const q = useBoss(week)
  return (
    <Page tone="dark">
      <TopBar back="/" backLabel="Not now" label={`Week ${week} boss`} dark />
      <Handoff
        data={q.data}
        error={q.error}
        onRetry={() => void q.refetch()}
        skeleton={<BossSkeleton />}
        label="the boss"
      >
        {(d) => <Fight d={d} week={week} />}
      </Handoff>
    </Page>
  )
}

function Fight({ d, week }: { d: BossDetail; week: Week }) {
  const readOnly = useReadOnly()
  const fight = useFightBoss(week)
  const undo = useUndoBoss(week)
  const [result, setResult] = useState<BossResult | null>(null)
  const [date, setDate] = useState(d.allowedDates?.max ?? '')

  return (
    <div className="flex flex-1 flex-col gap-4 px-5 pt-2 pb-8">
      <div>
        <h1 className="font-display text-[44px] leading-none font-extrabold text-gold">{d.boss.name}</h1>
        <p className="mt-2 text-[17px]">Win by: {d.boss.winBy}.</p>
        <p className="mt-2 text-[16px] font-bold text-[#ff9a76]">{d.safety}</p>
      </div>
      {d.won ? (
        <div className="rounded-[20px] bg-white/10 p-4">
          <p className="font-display text-[28px] font-bold">Defeated</p>
          <p className="text-[16px] text-[#ddd6f6]">
            +15 XP, unless a record on the same exercise already paid this week.
          </p>
          <Button
            variant="ghost"
            className="mt-3"
            disabled={readOnly}
            busy={undo.isPending}
            onClick={() => undo.mutate()}
          >
            Undo the win
          </Button>
          {undo.error && <Status kind="error">{errorMessage(undo.error)}</Status>}
        </div>
      ) : !d.available ? (
        <p className="text-[16px] text-[#ddd6f6]">
          This boss appears in week {week}. Skipping a boss costs nothing.
        </p>
      ) : (
        <>
          {d.record !== null && (
            <p className="text-[16px] text-[#ddd6f6]">
              Your record: {d.record}
              {d.boss.input === 'jog' ? ' min' : ' s'}
            </p>
          )}
          <AttemptForm
            input={d.boss.input}
            busy={fight.isPending}
            disabled={readOnly || !date}
            dateField={
              <div className="text-ink">
                <Field
                  id="boss-date"
                  label="Fought on"
                  type="date"
                  min={d.allowedDates?.min}
                  max={d.allowedDates?.max}
                  value={date}
                  onChange={(e) => setDate(e.target.value)}
                  className="[&_label]:text-white [&_p]:text-[#ddd6f6]"
                />
              </div>
            }
            onSubmit={(attempt) => fight.mutate({ date, attempt }, { onSuccess: setResult })}
          />
          {fight.error && <Status kind="error">{errorMessage(fight.error)}</Status>}
          {result && (
            <div role="status" className="rounded-[20px] bg-white/10 p-4">
              <p className="font-display text-[28px] font-bold text-gold">
                {result.won ? 'Boss defeated!' : 'Still standing'}
              </p>
              <p className="text-[16px]">{result.message}</p>
              {result.won && <p className="mt-1 text-[16px] text-[#ddd6f6]">Total XP {result.xp.after}</p>}
            </div>
          )}
        </>
      )}
    </div>
  )
}

function Stopwatch({ pose, onStop }: { pose: string; onStop: (seconds: number) => void }) {
  const [startedAt, setStartedAt] = useState<number | null>(null)
  const [now, setNow] = useState(0)
  useEffect(() => {
    if (startedAt === null) return
    const id = setInterval(() => setNow(Date.now()), 200)
    return () => clearInterval(id)
  }, [startedAt])
  const seconds = startedAt === null ? 0 : Math.max(0, Math.floor((now - startedAt) / 1000))
  return (
    <div className="flex items-center gap-4">
      <span role="timer" className="font-display text-[56px] leading-none font-extrabold tabular-nums">
        {seconds}
        <span className="text-[24px]"> s</span>
      </span>
      <Button
        variant={startedAt === null ? 'gold' : 'ghost'}
        onClick={() => {
          if (startedAt === null) {
            const at = Date.now()
            setNow(at)
            setStartedAt(at)
          } else {
            onStop(seconds)
            setStartedAt(null)
          }
        }}
      >
        {startedAt === null ? `Start ${pose}` : 'Stop'}
      </Button>
    </div>
  )
}

function AttemptForm({
  input,
  busy,
  disabled,
  dateField,
  onSubmit,
}: {
  input: BossDetail['boss']['input']
  busy: boolean
  disabled: boolean
  dateField: ReactNode
  onSubmit: (a: BossAttempt) => void
}) {
  const [v, setV] = useState<Record<string, string>>({})
  const num = (k: string) => Number(v[k] ?? '')
  const field = (k: string, label: string, step = 1) => (
    <Field
      id={`boss-${k}`}
      label={label}
      type="number"
      inputMode="decimal"
      min={0}
      step={step}
      value={v[k] ?? ''}
      onChange={(e) => setV((s) => ({ ...s, [k]: e.target.value }))}
      className="[&_label]:text-white [&_input]:text-ink"
    />
  )
  const needs: Record<typeof input, string[]> = {
    walk: ['minutes'],
    intervals: [],
    plank: ['seconds'],
    goblet: ['kg', 'reps'],
    jog: ['minutes'],
    hold: ['seconds'],
    final: ['weight', 'waist', 'plank', 'pushUps'],
  }
  const ready = needs[input].every((k) => (v[k] ?? '') !== '')

  const attempt = (): BossAttempt => {
    switch (input) {
      case 'walk':
        return { type: 'walk', minutes: num('minutes') }
      case 'intervals':
        return { type: 'intervals' }
      case 'plank':
        return { type: 'plank', seconds: num('seconds') }
      case 'goblet':
        return { type: 'goblet', kg: num('kg'), reps: num('reps') }
      case 'jog':
        return { type: 'jog', minutes: num('minutes') }
      case 'hold':
        return { type: 'hold', seconds: num('seconds') }
      case 'final':
        return {
          type: 'final',
          weight: num('weight'),
          waist: num('waist'),
          plank: num('plank'),
          pushUps: num('pushUps'),
        }
    }
  }

  const submit = (e: SubmitEvent) => {
    e.preventDefault()
    onSubmit(attempt())
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-4">
      {input === 'walk' && field('minutes', 'Outdoor walk (minutes)')}
      {input === 'intervals' && (
        <p className="text-[16px] text-[#ddd6f6]">
          Run this week's session with the timer. If no jog is skipped, claim the win here.
        </p>
      )}
      {input === 'plank' && (
        <>
          <Stopwatch pose="plank" onStop={(s) => setV((x) => ({ ...x, seconds: String(s) }))} />
          {field('seconds', 'Plank held (seconds)')}
        </>
      )}
      {input === 'hold' && (
        <>
          <Stopwatch pose="hold" onStop={(s) => setV((x) => ({ ...x, seconds: String(s) }))} />
          {field('seconds', 'Seconds held on your weaker side')}
        </>
      )}
      {input === 'goblet' && (
        <div className="grid grid-cols-2 gap-3">
          {field('kg', 'Goblet squat (kg)', 0.5)}
          {field('reps', 'Reps')}
        </div>
      )}
      {input === 'jog' && field('minutes', 'Longest continuous jog (minutes)', 0.5)}
      {input === 'final' && (
        <div className="grid grid-cols-2 gap-3">
          {field('weight', 'Weight (kg)', 0.1)}
          {field('waist', 'Waist (cm)', 0.5)}
          {field('plank', 'Plank (seconds)')}
          {field('pushUps', 'Push-ups')}
        </div>
      )}
      {dateField}
      <Button type="submit" disabled={disabled || !ready} busy={busy}>
        {input === 'intervals' ? 'Check my run' : 'Fight'}
      </Button>
    </form>
  )
}
