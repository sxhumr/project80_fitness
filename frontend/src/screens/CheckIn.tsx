import { Handoff } from '../components/motion/Handoff'
import { CheckInSkeleton } from '../components/skeletons'
import { useState } from 'react'
import { useParams } from 'react-router'
import {
  CHECK_IN_RESULT_TEXT,
  MISS_REASONS,
  type CheckInPreview,
  type CheckInResponse,
  type Feel,
  type MissReason,
  type Week,
} from '@project80/shared'
import { errorMessage } from '../api/client'
import { useCheckIn, useSubmitCheckIn, useUndoCheckIn } from '../api/queries'
import { useReadOnly } from '../auth/RequireAuth'
import { HoldToConfirm } from '../components/motion/HoldToConfirm'
import { PillTabs } from '../components/motion/PillTabs'
import { Button, ButtonLink, Card, H1, H2, Page, Status, TopBar } from '../components/ui'
import { formatLong, kg } from '../lib/format'
import { parseWeek } from '../lib/params'
import { NotFound } from './NotFound'

export function CheckIn() {
  const week = parseWeek(useParams().week)
  if (!week) return <NotFound />
  return <CheckInScreen week={week} />
}

function CheckInScreen({ week }: { week: Week }) {
  const q = useCheckIn(week)
  return (
    <Page>
      <TopBar back="/" backLabel="Close" />
      <Handoff
        data={q.data}
        error={q.error}
        onRetry={() => void q.refetch()}
        skeleton={<CheckInSkeleton />}
        label="the check-in"
      >
        {(p) => <Body p={p} />}
      </Handoff>
    </Page>
  )
}

const FEELS: readonly { value: Feel; label: string }[] = [
  { value: 'easy', label: 'Easy' },
  { value: 'right', label: 'About right' },
  { value: 'hard', label: 'Too hard' },
]

function Choice<T extends string>({
  value,
  selected,
  onPick,
  children,
}: {
  value: T
  selected: boolean
  onPick: (v: T) => void
  children: string
}) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      onClick={() => onPick(value)}
      className={`min-h-12 rounded-xl border-2 px-4 text-[16px] font-semibold ${selected ? 'border-jacaranda bg-jacaranda text-white' : 'border-line bg-white text-ink'}`}
    >
      {children}
    </button>
  )
}

function Stats({ p }: { p: CheckInPreview }) {
  const total = p.doneCount + p.unfinished.length
  return (
    <dl className="grid grid-cols-3 gap-2 text-center">
      <div className="rounded-2xl bg-lilac p-3">
        <dt className="text-[13px] text-muted">sessions</dt>
        <dd className="font-display text-[26px] font-extrabold">
          {p.doneCount} of {total}
        </dd>
      </div>
      <div className="rounded-2xl bg-lilac p-3">
        <dt className="text-[13px] text-muted">XP earned</dt>
        <dd className="font-display text-[26px] font-extrabold">+{p.xpEarned}</dd>
      </div>
      <div className="rounded-2xl bg-lilac p-3">
        <dt className="text-[13px] text-muted">
          average{p.weightChange !== null ? `, ${p.weightChange > 0 ? '+' : ''}${p.weightChange}` : ''}
        </dt>
        <dd className="font-display text-[26px] font-extrabold">
          {p.weightAverage !== null ? kg(p.weightAverage) : '–'}
        </dd>
      </div>
    </dl>
  )
}

function ReasonNote({ reason }: { reason: MissReason | undefined }) {
  if (!reason) return null
  return (
    <p className="mt-2 text-[15px] text-muted">
      Pot: {MISS_REASONS[reason].pot}. {MISS_REASONS[reason].next}
    </p>
  )
}

function Body({ p }: { p: CheckInPreview }) {
  const readOnly = useReadOnly()
  const submit = useSubmitCheckIn(p.week)
  const undo = useUndoCheckIn(p.week)
  const [reasons, setReasons] = useState<Record<string, MissReason>>({})
  const [feel, setFeel] = useState<Feel | null>(null)
  const [result, setResult] = useState<CheckInResponse | null>(null)

  const header = (
    <>
      <H1>Week {p.week} check-in</H1>
      <p className="text-[16px] text-muted">{p.name}</p>
      <Stats p={p} />
    </>
  )

  if (result || p.submitted) {
    const r = result ?? {
      ...CHECK_IN_RESULT_TEXT[p.submitted?.result ?? 'repeat'],
      result: p.submitted?.result,
    }
    return (
      <div className="flex flex-col gap-4 px-5 pt-2 pb-8">
        {header}
        <Card dark>
          <p className="font-display text-[32px] font-bold text-gold">{r.title}</p>
          <p className="mt-1 text-[16px] text-[#ddd6f6]">{r.why}</p>
          {result && result.pot > 0 && <p className="mt-2 text-[16px]">The pot now holds R{result.pot}.</p>}
        </Card>
        <p className="text-[15px] text-muted">Back up your data now: Settings, then Download backup.</p>
        <ButtonLink to="/campaign">See the campaign</ButtonLink>
        <HoldToConfirm
          label="Hold to undo this check-in"
          confirmPrompt="Undo this check-in? The reasons you gave and the level decision are removed."
          disabled={readOnly}
          busy={undo.isPending}
          onConfirm={() => undo.mutate(undefined, { onSuccess: () => setResult(null) })}
        />
        {undo.error && <Status kind="error">{errorMessage(undo.error)}</Status>}
      </div>
    )
  }

  if (!p.open) {
    return (
      <div className="flex flex-col gap-4 px-5 pt-2 pb-8">
        {header}
        <p className="text-[16px]">
          The check-in opens on the evening of {formatLong(p.opensOn)}. Until then, nothing counts as missed.
        </p>
      </div>
    )
  }

  const ready = feel !== null && p.unfinished.every((s) => reasons[s.id])
  return (
    <div className="flex flex-col gap-5 px-5 pt-2 pb-8">
      {header}
      {p.unfinished.map((s) => (
        <fieldset key={s.id}>
          <legend>
            <H2>What stopped {s.title.toLowerCase()}?</H2>
          </legend>
          <div className="mt-2 flex flex-wrap gap-2">
            {(Object.keys(MISS_REASONS) as MissReason[]).map((r) => (
              <Choice
                key={r}
                value={r}
                selected={reasons[s.id] === r}
                onPick={(v) => setReasons((x) => ({ ...x, [s.id]: v }))}
              >
                {MISS_REASONS[r].label}
              </Choice>
            ))}
          </div>
          <ReasonNote reason={reasons[s.id]} />
        </fieldset>
      ))}
      <section className="flex flex-col gap-2">
        <H2>How did the week feel?</H2>
        <PillTabs label="How did the week feel?" options={FEELS} value={feel} onChange={setFeel} />
      </section>
      {submit.error && <Status kind="error">{errorMessage(submit.error)}</Status>}
      <Button
        disabled={readOnly || !ready}
        busy={submit.isPending}
        onClick={() => feel && submit.mutate({ feel, reasons }, { onSuccess: setResult })}
      >
        Submit check-in
      </Button>
    </div>
  )
}
