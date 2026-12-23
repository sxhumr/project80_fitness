import { useState, type SubmitEvent } from 'react'
import { Link } from 'react-router'
import { WEEK_INFO, type GameState } from '@project80/shared'
import { errorMessage } from '../api/client'
import { useDeleteWalk, useGameState, useSaveWalk } from '../api/queries'
import { Hills } from '../art/Hills'
import { useReadOnly } from '../auth/RequireAuth'
import { TabBar } from '../components/TabBar'
import { WeekStrip } from '../components/WeekStrip'
import { Button, ButtonLink, Card, ErrorState, Loading, Page, Status, XpBar } from '../components/ui'
import { formatLong, missionLine, sessionPath } from '../lib/format'

export function Today() {
  const state = useGameState()
  return (
    <Page>
      {state.isPending ? (
        <Loading />
      ) : state.isError ? (
        <ErrorState error={state.error} onRetry={() => void state.refetch()} />
      ) : (
        <TodayView s={state.data} />
      )}
      <TabBar />
    </Page>
  )
}

function Header({ s }: { s: GameState }) {
  const heading =
    s.week === null
      ? s.dayNumber < 1
        ? `${1 - s.dayNumber} days to go`
        : 'Season 1 complete'
      : `Day ${s.dayNumber} of 40`
  return (
    <header className="relative h-[304px] overflow-hidden">
      <Hills className="absolute inset-0 h-full w-full" />
      <div className="absolute inset-x-5 top-6 flex items-start justify-between">
        <div>
          <p className="text-[15px] font-semibold">{formatLong(s.today)}</p>
          <h1 className="font-display mt-0.5 text-[46px] leading-none font-extrabold">{heading}</h1>
          {s.week && (
            <p className="mt-1 text-[15px] font-semibold">
              Level {s.level}, {WEEK_INFO[s.week].name}
            </p>
          )}
        </div>
        <Link
          to="/badges"
          aria-label="Your badges"
          className="flex h-12 w-12 items-center justify-center rounded-full bg-ink"
        >
          <svg
            aria-hidden="true"
            width="24"
            height="24"
            viewBox="0 0 24 24"
            fill="none"
            stroke="#FFC233"
            strokeWidth="2"
            strokeLinejoin="round"
          >
            <circle cx="12" cy="9" r="6" />
            <path d="M8.5 14 7 22l5-3 5 3-1.5-8" />
          </svg>
        </Link>
      </div>
    </header>
  )
}

function Mission({ s }: { s: GameState }) {
  const m = s.mission
  if (!m) {
    return (
      <Card dark>
        <p className="text-[14px] font-semibold text-[#cfc4f5]">This week</p>
        <h2 className="font-display mt-1 text-[32px] leading-tight font-bold">Every mission is done</h2>
        <p className="mt-1 text-[15px] text-[#ddd6f6]">Rest well. Nothing here asks for extra training.</p>
      </Card>
    )
  }
  const isToday = m.date === s.today
  const label = isToday
    ? "Today's mission"
    : s.restDay
      ? `Rest day. Next up: ${formatLong(m.date)}`
      : 'Still to do this week'
  return (
    <Card dark>
      <div className="flex justify-between text-[14px] font-semibold text-[#cfc4f5]">
        <span>{label}</span>
        <span className="text-gold">+{m.xp} XP</span>
      </div>
      <h2 className="font-display mt-1 text-[32px] leading-[1.05] font-bold">{m.title}</h2>
      <p className="mt-1 text-[15px] leading-snug text-[#ddd6f6]">{missionLine(m.kind, s.level)}</p>
      {m.state !== 'upcoming' && (
        <ButtonLink to={sessionPath(m)} className="mt-4 w-full">
          {m.kind === 'cardio' ? 'Start run' : 'Start session'}
        </ButtonLink>
      )}
    </Card>
  )
}

function TodayView({ s }: { s: GameState }) {
  const current = s.week ? s.weeks[s.week - 1] : null
  return (
    <>
      <Header s={s} />
      <div className="flex flex-1 flex-col gap-4 px-5 pt-4 pb-6">
        {!s.baselineSaved && (
          <Card className="border-2 border-gold">
            <p className="font-display text-[22px] font-bold">Start with your baseline</p>
            <p className="mt-1 text-[15px] text-muted">
              Weight, waist, plank and push-ups. Records are measured against it.
            </p>
            <ButtonLink to="/baseline" className="mt-3 w-full">
              Save baseline
            </ButtonLink>
          </Card>
        )}
        <XpBar {...s.rank} name={s.rank.name} />
        {s.pausedNote && <Status kind="ok">{s.pausedNote}</Status>}
        <Mission s={s} />
        {s.days.length > 0 && <WeekStrip days={s.days} />}
        {current && !current.boss.won && (
          <Link
            to={`/boss/${current.week}`}
            className="flex min-h-12 items-center justify-between text-[15px]"
          >
            <span>
              <b>Boss still standing:</b> {current.boss.name}
            </span>
            <span className="font-bold text-ember">+15 XP</span>
          </Link>
        )}
        {current?.checkInOpen && (
          <ButtonLink to={`/check-in/${current.week}`} variant="ink">
            Week {current.week} check-in is open
          </ButtonLink>
        )}
        {s.week && <BonusWalk s={s} />}
      </div>
    </>
  )
}

function BonusWalk({ s }: { s: GameState }) {
  const readOnly = useReadOnly()
  const save = useSaveWalk()
  const remove = useDeleteWalk()
  const [minutes, setMinutes] = useState('')
  const walk = s.walkToday

  const submit = (e: SubmitEvent) => {
    e.preventDefault()
    save.mutate({ date: s.today, minutes: Number(minutes) }, { onSuccess: () => setMinutes('') })
  }

  return (
    <Card>
      <h2 className="font-display text-[22px] font-bold">Bonus walk</h2>
      {walk ? (
        <div className="mt-1 flex items-center justify-between gap-3">
          <p className="text-[15px]">
            {walk.minutes} min today{walk.minutes >= 20 ? ', +10 XP' : '. 20 min earns XP.'}
          </p>
          <Button
            variant="danger"
            disabled={readOnly}
            busy={remove.isPending}
            onClick={() => remove.mutate(s.today)}
          >
            Undo
          </Button>
        </div>
      ) : (
        <form onSubmit={submit} className="mt-2 flex items-end gap-3">
          <div className="flex-1">
            <label htmlFor="walk-min" className="block text-[15px] font-semibold">
              Minutes walked today
            </label>
            <input
              id="walk-min"
              type="number"
              inputMode="numeric"
              min={1}
              max={600}
              value={minutes}
              onChange={(e) => setMinutes(e.target.value)}
              className="mt-1 min-h-12 w-full rounded-xl border-2 border-line px-3 text-[17px]"
            />
          </div>
          <Button type="submit" variant="ghost" disabled={readOnly || !minutes} busy={save.isPending}>
            Log walk
          </Button>
        </form>
      )}
      <p className="mt-2 text-[14px] text-muted">At least 20 minutes, one a day, for 10 XP.</p>
      {(save.error ?? remove.error) && (
        <Status kind="error">{errorMessage(save.error ?? remove.error)}</Status>
      )}
    </Card>
  )
}
