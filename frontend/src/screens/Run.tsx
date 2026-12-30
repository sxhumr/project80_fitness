import { useEffect, useState, type SubmitEvent } from 'react'
import { isWalk, type RunSegmentKind, type SessionDetail } from '@project80/shared'
import { errorMessage } from '../api/client'
import { useLogSession } from '../api/queries'
import { useReadOnly } from '../auth/RequireAuth'
import { DoneOnField, SessionShell, defaultDate, useAfterSave } from '../components/SessionShell'
import { Button, Card, Field, Status } from '../components/ui'
import {
  clock,
  createTimer,
  elapsedMinutes,
  isRunning,
  longestJog,
  pause,
  skip,
  start,
  tick,
  type TimerState,
} from '../lib/timer'
import { useWakeLock } from '../lib/useWakeLock'

export function Run() {
  return <SessionShell>{(d) => <RunPanel d={d} />}</SessionShell>
}

const MODE: Record<RunSegmentKind, { title: string; cue: string }> = {
  warmup: { title: 'Warm up', cue: 'Easy walk. Loosen up.' },
  jog: { title: 'Jog', cue: 'Easy pace. You should be able to talk.' },
  walk: { title: 'Walk', cue: 'Brisk walk. Get your breath back.' },
  cooldown: { title: 'Cool down', cue: 'Slow walk. Well done.' },
}

/** On a walking day the walk is the session, not the rest between jogs. */
const WALKING = { title: 'Walk', cue: 'Steady pace. You should be able to talk.' }

const storageKey = (id: string) => `p80-run-${id}`

/** The timer survives a reload or a locked phone: it is saved on every change and rebuilt from the clock. */
function loadTimer(d: SessionDetail): TimerState {
  const segments = d.run?.segments ?? []
  try {
    const saved = localStorage.getItem(storageKey(d.session.id))
    if (saved) {
      const parsed = JSON.parse(saved) as TimerState
      if (JSON.stringify(parsed.segments) === JSON.stringify(segments)) return parsed
    }
  } catch {
    // A broken saved timer is not worth an error; start fresh.
  }
  return createTimer(segments)
}

function RunPanel({ d }: { d: SessionDetail }) {
  const [manual, setManual] = useState(d.session.state === 'done')
  const [timer, setTimer] = useState(() => loadTimer(d))
  const [now, setNow] = useState(() => Date.now())
  const running = isRunning(timer)
  useWakeLock(running)

  useEffect(() => {
    if (!running) return
    const id = setInterval(() => setNow(Date.now()), 250)
    return () => clearInterval(id)
  }, [running])

  useEffect(() => {
    localStorage.setItem(storageKey(d.session.id), JSON.stringify(timer))
  }, [timer, d.session.id])

  if (!d.run) return null
  const live = tick(timer, now)
  const seg = live.segments[live.index]
  const next = live.segments[live.index + 1]
  if (!seg) return null
  const jogs = live.segments.filter((s) => s.kind === 'jog').length
  const walking = isWalk(d.session.kind)
  const mode = walking && seg.kind === 'walk' ? WALKING : MODE[seg.kind]
  const finished = live.finished || manual

  const act = (fn: (s: TimerState, at: number) => TimerState) => {
    const at = Date.now()
    setNow(at)
    setTimer((s) => fn(s, at))
  }

  if (finished) {
    return (
      <FinishForm
        d={d}
        fromTimer={live.finished}
        minutes={live.finished ? elapsedMinutes(live, now) : undefined}
        skipped={live.finished ? live.skippedJogs : undefined}
        longest={live.finished ? longestJog(live) : undefined}
        onDiscard={() => {
          localStorage.removeItem(storageKey(d.session.id))
          setTimer(createTimer(d.run?.segments ?? []))
          setManual(false)
        }}
      />
    )
  }

  return (
    <div className="on-dark flex flex-col gap-4 rounded-[20px] bg-ink p-5 text-white">
      <p className="text-[15px] text-[#ddd6f6]">
        {d.run.description}. {d.run.totalMinutes} min in all.
      </p>
      <div>
        <h2 className="font-display text-[44px] leading-none font-extrabold text-gold">{mode.title}</h2>
        <p className="mt-1 text-[16px] text-[#ddd6f6]">{mode.cue}</p>
      </div>
      <div
        role="timer"
        aria-live="off"
        className="font-display text-[88px] leading-none font-extrabold tabular-nums"
      >
        {clock(live.remainingMs)}
      </div>
      <p className="text-[15px] text-[#ddd6f6]">
        {next ? `Next: ${MODE[next.kind].title.toLowerCase()}, ${next.minutes} min` : 'Last stretch'}
      </p>
      <ol className="flex gap-1" aria-label={`Interval ${live.index + 1} of ${live.segments.length}`}>
        {live.segments.map((s, i) => (
          <li
            key={i}
            className={`h-2 flex-1 rounded-full ${i < live.index ? 'bg-gold' : i === live.index ? 'bg-white' : 'bg-white/25'}`}
            style={{ flexGrow: s.minutes }}
          />
        ))}
      </ol>
      {seg.round > 0 && !walking && (
        <p className="text-[15px] font-semibold">
          Round {seg.round} of {Math.max(1, jogs)}
        </p>
      )}
      <div className="flex gap-3">
        <Button className="flex-1" onClick={() => act(running ? pause : start)}>
          {running ? 'Pause' : live.elapsedMs > 0 || live.index > 0 ? 'Resume' : 'Start'}
        </Button>
        <Button variant="ghost" className="flex-1" onClick={() => act(skip)}>
          Skip
        </Button>
      </div>
      <button
        type="button"
        className="min-h-12 text-left text-[15px] font-semibold text-gold underline"
        onClick={() => setManual(true)}
      >
        Already {walking ? 'walked' : 'ran'}? Log it without the timer
      </button>
    </div>
  )
}

function FinishForm({
  d,
  fromTimer,
  minutes,
  skipped,
  longest,
  onDiscard,
}: {
  d: SessionDetail
  fromTimer: boolean
  minutes?: number
  skipped?: number
  longest?: number
  onDiscard: () => void
}) {
  const readOnly = useReadOnly()
  const log = useLogSession(d.session.id)
  const afterSave = useAfterSave()
  const walking = isWalk(d.session.kind)
  const prev = d.session.log
  const [date, setDate] = useState(defaultDate(d))
  const [mins, setMins] = useState(String(minutes ?? prev?.minutes ?? d.run?.totalMinutes ?? ''))
  const [km, setKm] = useState(prev?.km?.toString() ?? '')
  const [continuous, setContinuous] = useState(prev?.details?.continuousKm?.toString() ?? '')

  const submit = (e: SubmitEvent) => {
    e.preventDefault()
    const details = {
      ...(fromTimer && !walking ? { intervalsSkipped: skipped ?? 0, longestJogMinutes: longest ?? 0 } : {}),
      ...(continuous ? { continuousKm: Number(continuous) } : {}),
    }
    log.mutate(
      {
        status: 'done',
        date,
        minutes: mins ? Number(mins) : undefined,
        km: km ? Number(km) : undefined,
        details: Object.keys(details).length ? details : undefined,
      },
      {
        onSuccess: (xp) => {
          localStorage.removeItem(storageKey(d.session.id))
          afterSave(d.session.id)(xp)
        },
      },
    )
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-4">
      {fromTimer && (
        <Card className="bg-lilac">
          <p className="text-[16px]">
            <b>{walking ? 'Walk finished.' : 'Run finished.'}</b>{' '}
            {walking
              ? 'Well done.'
              : skipped === 0
                ? 'Every interval, no skips.'
                : `${skipped} jog${skipped === 1 ? '' : 's'} skipped.`}
          </p>
        </Card>
      )}
      <div className="flex gap-3">
        <Field
          id="mins"
          className="flex-1"
          label="Minutes"
          type="number"
          inputMode="numeric"
          min={0}
          max={600}
          value={mins}
          onChange={(e) => setMins(e.target.value)}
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
      {!walking && (
        <Field
          id="continuous"
          label="Longest stretch without stopping (km)"
          type="number"
          inputMode="decimal"
          min={0}
          max={100}
          step={0.1}
          value={continuous}
          onChange={(e) => setContinuous(e.target.value)}
          hint="Optional. 2 km earns the Distance Runner badge."
        />
      )}
      <DoneOnField d={d} value={date} onChange={setDate} />
      {log.error && <Status kind="error">{errorMessage(log.error)}</Status>}
      <Button type="submit" disabled={readOnly || !date} busy={log.isPending}>
        Finish and claim XP
      </Button>
      <Button variant="ghost" onClick={onDiscard}>
        {fromTimer ? 'Discard and restart the timer' : 'Use the timer instead'}
      </Button>
    </form>
  )
}
