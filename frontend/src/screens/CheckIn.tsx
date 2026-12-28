import { Handoff } from '../components/motion/Handoff'
import { CheckInSkeleton } from '../components/skeletons'
import { useState } from 'react'
import { useParams } from 'react-router'
import {
  CHECK_IN_RESULT_TEXT,
  EXCUSE_NOTE_MAX,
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
import { ExcuseReview } from '../components/ExcuseReview'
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

function ReasonNote({ reason, partnered }: { reason: MissReason | undefined; partnered: boolean }) {
  if (!reason) return null
  return (
    <p className="mt-2 text-[15px] text-muted">
      Pot: {partnered ? 'your partner decides' : MISS_REASONS[reason].pot}. {MISS_REASONS[reason].next}
    </p>
  )
}

function Body({ p }: { p: CheckInPreview }) {
  const readOnly = useReadOnly()
  const submit = useSubmitCheckIn(p.week)
  const undo = useUndoCheckIn(p.week)
  const [reasons, setReasons] = useState<Record<string, MissReason>>({})
  const [notes, setNotes] = useState<Record<string, string>>({})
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
        {p.submitted && p.unfinished.map((s) => <ExcuseReview key={s.id} session={s} />)}
        <p className="text-[15px] text-muted">Back up your data now: Settings, then Download backup.</p>
        <ButtonLink to="/campaign">See the campaign</ButtonLink>
        {!p.canUndo && (
          <p className="text-[15px] text-muted">
            Your partner has answered, so this check-in is settled and cannot be undone.
          </p>
        )}
        <HoldToConfirm
          label="Hold to undo this check-in"
          confirmPrompt="Undo this check-in? The reasons you gave and the level decision are removed."
          disabled={readOnly || !p.canUndo}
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
          <ReasonNote reason={reasons[s.id]} partnered={p.partner !== null} />
          <label htmlFor={`note-${s.id}`} className="mt-3 block text-[15px] font-semibold">
            Note (optional)
          </label>
          <textarea
            id={`note-${s.id}`}
            rows={2}
            maxLength={EXCUSE_NOTE_MAX}
            value={notes[s.id] ?? ''}
            onChange={(e) => setNotes((x) => ({ ...x, [s.id]: e.target.value }))}
            className="mt-1 block w-full rounded-xl border-2 border-line bg-white px-3 py-2 text-[17px] focus:border-jacaranda"
          />
        </fieldset>
      ))}
      <section className="flex flex-col gap-2">
        <H2>How did the week feel?</H2>
        <PillTabs label="How did the week feel?" options={FEELS} value={feel} onChange={setFeel} />
      </section>
      {p.partner && p.unfinished.length > 0 && (
        <p className="rounded-2xl bg-lilac p-4 text-[16px] wrap-anywhere">
          <b>{p.partner.name} will see</b> each missed workout, its date, your reason and your note. They have
          3 days to answer, and your next level does not wait for them.
        </p>
      )}
      {submit.error && <Status kind="error">{errorMessage(submit.error)}</Status>}
      <Button
        disabled={readOnly || !ready}
        busy={submit.isPending}
        onClick={() =>
          feel &&
          submit.mutate({ feel, reasons, notes, partnerId: p.partner?.id ?? null }, { onSuccess: setResult })
        }
      >
        Submit check-in
      </Button>
    </div>
  )
}
