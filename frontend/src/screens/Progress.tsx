import { Handoff } from '../components/motion/Handoff'
import { ProgressSkeleton } from '../components/skeletons'
import { useState, type SubmitEvent } from 'react'
import type { GameState, ProgressData } from '@project80/shared'
import { errorMessage } from '../api/client'
import { useDeleteBody, useGameState, useProgress, useSaveBody } from '../api/queries'
import { useReadOnly } from '../auth/RequireAuth'
import { WeightChart } from '../components/WeightChart'
import { HoldToConfirm } from '../components/motion/HoldToConfirm'
import { PillTabs } from '../components/motion/PillTabs'
import { Button, Card, Empty, Field, H1, H2, Page, Status } from '../components/ui'
import { formatLong, kg } from '../lib/format'

export function Progress() {
  const progress = useProgress()
  const state = useGameState()
  return (
    <Page nav>
      <Handoff
        data={progress.data && state.data ? { p: progress.data, s: state.data } : undefined}
        error={progress.error ?? state.error}
        onRetry={() => void Promise.all([progress.refetch(), state.refetch()])}
        skeleton={<ProgressSkeleton />}
        label="progress"
      >
        {(d) => <View p={d.p} s={d.s} />}
      </Handoff>
    </Page>
  )
}

function headline(p: ProgressData): { title: string; sub: string } {
  const w = p.weeklyWeights
  const first = w[0]
  const last = w.at(-1)
  if (!first || !last)
    return {
      title: 'Your progress',
      sub: 'Log your weight three mornings a week. Progress is judged on weekly averages.',
    }
  const change = Math.round((last.average - first.average) * 10) / 10
  const title =
    w.length < 2
      ? `${kg(last.average)} this week`
      : change < 0
        ? `Down ${kg(-change)} in ${w.length} weeks`
        : `${kg(last.average)} weekly average`
  const sub =
    p.forecast !== null
      ? `At this pace, an estimated ${kg(p.forecast)} by 31 January.`
      : 'A forecast appears once there are two weekly averages.'
  return { title, sub }
}

function View({ p, s }: { p: ProgressData; s: GameState }) {
  const { title, sub } = headline(p)
  const waistNow = p.waists.at(-1)
  const waistFirst = p.waists[0]
  return (
    <div className="flex flex-col gap-4 px-5 pt-6 pb-8">
      <div>
        <H1>{title}</H1>
        <p className="mt-1 text-[16px] text-muted">{sub}</p>
      </div>
      {p.tooFast && (
        <Card className="border-2 border-ember/40">
          <p className="text-[16px]">
            <b>Faster than planned.</b> Your average fell by more than 1 kg a week for two weeks. Eat a little
            more: steady wins here.
          </p>
        </Card>
      )}
      {p.weights.length > 0 ? (
        <WeightChart
          entries={p.weights}
          weekly={p.weeklyWeights}
          target={p.targetWeight}
          forecast={p.forecast}
        />
      ) : (
        <Empty title="No weights yet">Add this morning's weight below.</Empty>
      )}
      <BodyForm today={s.today} />
      <dl className="grid grid-cols-2 gap-3">
        <div className="rounded-2xl bg-lilac p-3">
          <dd className="font-display text-[28px] font-extrabold">
            {p.doneSessions} of {p.totalSessions}
          </dd>
          <dt className="text-[14px] text-muted">sessions done</dt>
        </div>
        <div className="rounded-2xl bg-lilac p-3">
          <dd className="font-display text-[28px] font-extrabold">
            {waistNow && waistFirst && waistNow !== waistFirst
              ? `${Math.round((waistNow.value - waistFirst.value) * 10) / 10} cm`
              : '–'}
          </dd>
          <dt className="text-[14px] text-muted">{waistNow ? `waist, now ${waistNow.value} cm` : 'waist'}</dt>
        </div>
        <div className="rounded-2xl bg-lilac p-3">
          <dd className="font-display text-[28px] font-extrabold">R{p.pot}</dd>
          <dt className="text-[14px] text-muted">in the pot</dt>
        </div>
        <div className="rounded-2xl bg-lilac p-3">
          <dd className="font-display text-[28px] font-extrabold">{s.xp}</dd>
          <dt className="text-[14px] text-muted">XP, {s.rank.name}</dt>
        </div>
      </dl>
      <section>
        <H2>XP by week</H2>
        <ol className="mt-2 flex h-32 items-end gap-2" aria-label="XP earned each week">
          {p.xpByWeek.map((w) => (
            <li
              key={w.week}
              className="flex flex-1 flex-col items-center gap-1 text-[13px] font-semibold text-muted"
            >
              <span className="text-ink">{w.xp}</span>
              <span
                className="w-full rounded-t-lg bg-gold"
                style={{ height: `${Math.max(4, (w.xp / 200) * 80)}px` }}
              />
              <span>W{w.week}</span>
            </li>
          ))}
        </ol>
      </section>
      <section>
        <H2>Records since day 1</H2>
        {p.records.length === 0 ? (
          <Empty title="No records yet">Save your baseline and log a strength session to start.</Empty>
        ) : (
          <ul className="mt-2 flex flex-col">
            {p.records.map((r) => (
              <li
                key={r.metric}
                className="flex min-h-12 items-center justify-between border-b border-line text-[15px]"
              >
                <span>{r.label}</span>
                <span>
                  {r.improved && <span className="text-muted">{r.first} to </span>}
                  <b className={r.improved ? 'text-jacaranda' : undefined}>{r.best}</b>
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>
      <HealthDays p={p} />
      <RecentEntries p={p} />
    </div>
  )
}

const MEASUREMENTS = [
  { value: 'weight', label: 'Weight' },
  { value: 'waist', label: 'Waist' },
] as const

function BodyForm({ today }: { today: string }) {
  const readOnly = useReadOnly()
  const save = useSaveBody()
  const [type, setType] = useState<'weight' | 'waist'>('weight')
  const [date, setDate] = useState(today)
  const [value, setValue] = useState('')

  const submit = (e: SubmitEvent) => {
    e.preventDefault()
    save.mutate({ type, date, value: Number(value) }, { onSuccess: () => setValue('') })
  }

  return (
    <Card>
      <form onSubmit={submit} className="flex flex-col gap-3">
        <H2>Log a measurement</H2>
        <PillTabs label="Measurement" options={MEASUREMENTS} value={type} onChange={setType} />
        {/* Stacked: side by side, iPhone Safari's wide native date control pushed out of the card. */}
        <div className="flex flex-col gap-3">
          <Field
            id="body-value"
            label={type === 'weight' ? 'kg' : 'cm'}
            type="number"
            inputMode="decimal"
            step={type === 'weight' ? 0.1 : 0.5}
            min={type === 'weight' ? 30 : 40}
            max={type === 'weight' ? 300 : 250}
            value={value}
            onChange={(e) => setValue(e.target.value)}
          />
          <Field
            id="body-date"
            label="Date"
            type="date"
            max={today}
            value={date}
            onChange={(e) => setDate(e.target.value)}
          />
        </div>
        {save.error && <Status kind="error">{errorMessage(save.error)}</Status>}
        {save.isSuccess && <Status kind="ok">Saved.</Status>}
        <Button type="submit" variant="ink" disabled={readOnly || !value || !date} busy={save.isPending}>
          Save {type}
        </Button>
        <p className="text-[14px] text-muted">
          Weigh in three mornings a week. No XP for the scale: only for showing up.
        </p>
      </form>
    </Card>
  )
}

function RecentEntries({ p }: { p: ProgressData }) {
  const readOnly = useReadOnly()
  const remove = useDeleteBody()
  const entries = [...p.weights, ...p.waists].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 8)
  if (entries.length === 0) return null
  return (
    <section>
      <H2>Recent measurements</H2>
      <ul className="mt-2 flex flex-col">
        {entries.map((e) => (
          <li
            key={e.id}
            className="flex min-h-12 items-center justify-between gap-2 border-b border-line text-[15px]"
          >
            <span>
              {formatLong(e.date)}: {e.type === 'weight' ? kg(e.value) : `${e.value} cm waist`}
            </span>
            {e.date === p.baseline?.date ? (
              <span className="text-[14px] text-muted">Baseline</span>
            ) : (
              <HoldToConfirm
                compact
                label="Hold to delete"
                accessibleLabel={`Delete ${e.type} on ${formatLong(e.date)}`}
                confirmPrompt={`Delete the ${e.type} entry for ${formatLong(e.date)}?`}
                disabled={readOnly}
                busy={
                  remove.isPending && remove.variables.date === e.date && remove.variables.type === e.type
                }
                onConfirm={() => remove.mutate({ type: e.type, date: e.date })}
              />
            )}
          </li>
        ))}
      </ul>
      {remove.error && <Status kind="error">{errorMessage(remove.error)}</Status>}
    </section>
  )
}

/** Steps and sleep from a health import: for interest only, they never earn XP. */
function HealthDays({ p }: { p: ProgressData }) {
  const days = p.healthDays.slice(-7).reverse()
  if (days.length === 0) return null
  return (
    <section>
      <H2>Steps and sleep</H2>
      <p className="text-[14px] text-muted">
        From your health import. For interest only: they don't earn XP.
      </p>
      <ul className="mt-2 flex flex-col">
        {days.map((d) => (
          <li
            key={d.date}
            className="flex min-h-12 items-center justify-between gap-2 border-b border-line text-[15px]"
          >
            <span>{formatLong(d.date)}</span>
            <span className="text-right">
              {d.steps !== null && <span>{d.steps.toLocaleString('en-GB')} steps</span>}
              {d.steps !== null && d.sleepMinutes !== null && <span className="text-muted"> · </span>}
              {d.sleepMinutes !== null && (
                <span>
                  {Math.floor(d.sleepMinutes / 60)} h {d.sleepMinutes % 60} min sleep
                </span>
              )}
            </span>
          </li>
        ))}
      </ul>
    </section>
  )
}
