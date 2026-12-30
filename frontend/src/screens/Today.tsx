import { Leaderboard } from '../components/Leaderboard'
import { Bone, Handoff } from '../components/motion/Handoff'
import { PillTabs } from '../components/motion/PillTabs'
import { TodaySkeleton } from '../components/skeletons'
import { useState, type SubmitEvent } from 'react'
import { Link, useSearchParams } from 'react-router'
import { RANKS, isWalk, type GameState, type TodayReminder } from '@project80/shared'
import { errorMessage } from '../api/client'
import { useDeleteWalk, useGameState, useProgress, useNotifications, useSaveWalk } from '../api/queries'
import { Hills } from '../art/Hills'
import { useReadOnly } from '../auth/RequireAuth'
import { WeekStrip } from '../components/WeekStrip'
import { XpByWeek } from '../components/XpByWeek'
import { Button, ButtonLink, Card, H2, Page, Status, XpBar } from '../components/ui'
import { formatLong, sessionPath } from '../lib/format'

export function Today() {
  const state = useGameState()
  return (
    <Page nav>
      <Handoff
        data={state.data}
        error={state.error}
        onRetry={() => void state.refetch()}
        skeleton={<TodaySkeleton />}
        label="today"
      >
        {(s) => <TodayView s={s} />}
      </Handoff>
    </Page>
  )
}

function Header({ s }: { s: GameState }) {
  const heading =
    s.week === null
      ? s.dayNumber < 1
        ? `${1 - s.dayNumber} day${s.dayNumber === 0 ? '' : 's'} to go`
        : s.campaign.plan === 'yoga'
          ? 'Plan complete'
          : 'Season 1 complete'
      : `Day ${s.dayNumber} of 40`
  // 16:9, cropped evenly from the 390 × 304 artwork so the flag clears the heading. Today's date moved
  // into the reminder card below.
  return (
    <header className="relative aspect-video w-full shrink-0 overflow-hidden">
      <Hills className="absolute inset-0 h-full w-full" align="xMidYMid slice" />
      <div className="absolute inset-x-5 top-4 flex items-start justify-between">
        <div>
          <h1 className="font-display text-[44px] leading-none font-extrabold">{heading}</h1>
          {s.week && (
            <p className="mt-1 text-[15px] font-semibold">
              Level {s.level}, {s.weeks[s.week - 1]?.name}
            </p>
          )}
        </div>
        <Link
          to="/badges"
          aria-label="Your badges"
          className="pressable flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-ink"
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

function todayLine(r: TodayReminder, s: GameState): string {
  if (s.week === null)
    return s.dayNumber < 1 ? 'The campaign has not started yet' : 'All 40 days are complete'
  if (!r.session) return 'Today is a rest day'
  if (r.session.state === 'done') return `${r.session.title}: done`
  return r.session.title
}

/** A quick reminder that reads at a glance: the date, what today is, what it involves, and what is next. */
function Reminder({ s }: { s: GameState }) {
  const r = s.reminder
  const open = r.session?.state === 'open'
  return (
    <Card dark>
      <p className="font-display text-[26px] leading-tight font-bold">{formatLong(r.date)}</p>
      <div className="mt-1 flex items-baseline justify-between gap-3">
        <h2 className="text-[18px] font-semibold text-[#ddd6f6]">{todayLine(r, s)}</h2>
        {open && r.session && <span className="shrink-0 font-semibold text-gold">+{r.session.xp} XP</span>}
      </div>
      {r.session && r.summary && <p className="mt-1 text-[15px] leading-snug text-[#cfc4f5]">{r.summary}</p>}
      {r.items.length > 0 && (
        <ul
          className="mt-3 flex flex-col divide-y divide-white/10 rounded-2xl bg-white/5 px-3"
          aria-label="Today's plan"
        >
          {r.items.map((item) => (
            <li key={item.label} className="flex justify-between gap-3 py-2 text-[15px]">
              <span>{item.label}</span>
              <span className="shrink-0 font-semibold text-gold">{item.detail}</span>
            </li>
          ))}
        </ul>
      )}
      {open && r.session && (
        <ButtonLink to={sessionPath(r.session)} className="mt-4 w-full">
          {r.session.kind === 'cardio'
            ? 'Start run'
            : isWalk(r.session.kind)
              ? 'Start walk'
              : 'Start session'}
        </ButtonLink>
      )}
      {r.next && (
        <div className="mt-4 border-t border-white/15 pt-3">
          <p className="text-[13px] font-semibold tracking-wide text-[#cfc4f5] uppercase">Next up</p>
          <p className="mt-0.5 text-[16px]">
            <b>{formatLong(r.next.date)}</b>: {r.next.title}
          </p>
          <p className="text-[15px] leading-snug text-[#cfc4f5]">{r.next.summary}</p>
        </div>
      )}
      {r.stillOpen.length > 0 && (
        <p className="mt-3 text-[15px] text-[#cfc4f5]">
          Still open this week:{' '}
          {r.stillOpen.map((x, i) => (
            <span key={x.id}>
              {i > 0 && ', '}
              <Link to={sessionPath(x)} className="font-semibold text-gold underline">
                {x.title}
              </Link>
            </span>
          ))}
        </p>
      )}
    </Card>
  )
}

const VIEWS = [
  { value: 'level', label: 'Level' },
  { value: 'xp', label: 'XP' },
  { value: 'leaderboard', label: 'Leaderboard' },
] as const
type View = (typeof VIEWS)[number]['value']

function TodayView({ s }: { s: GameState }) {
  // ?view=leaderboard opens it directly, for links from other screens.
  const [params] = useSearchParams()
  const [view, setView] = useState<View>(params.get('view') === 'leaderboard' ? 'leaderboard' : 'level')
  const unread = useNotifications(30_000).data?.unread ?? 0
  const options = VIEWS.map((v) => (v.value === 'leaderboard' ? { ...v, badge: unread } : v))
  return (
    <>
      <Header s={s} />
      <div className="flex flex-1 flex-col gap-4 px-5 pt-4 pb-6">
        <PillTabs label="Today view" options={options} value={view} onChange={setView} />
        {view === 'level' && <LevelView s={s} />}
        {view === 'xp' && <XpView s={s} />}
        {view === 'leaderboard' && <Leaderboard />}
      </div>
    </>
  )
}

function LevelView({ s }: { s: GameState }) {
  const current = s.week ? s.weeks[s.week - 1] : null
  return (
    <>
      {/* The yoga plan has no fitness test, so nothing is measured against a baseline. */}
      {!s.baselineSaved && s.campaign.plan !== 'yoga' && (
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
      <Reminder s={s} />
      {s.days.length > 0 && <WeekStrip days={s.days} />}
      {current && !current.boss.won && (
        <Link to={`/boss/${current.week}`} className="flex min-h-12 items-center justify-between text-[15px]">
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
      <ButtonLink to="/import" variant="ghost">
        Import health data
      </ButtonLink>
    </>
  )
}

function XpView({ s }: { s: GameState }) {
  const progress = useProgress()
  return (
    <>
      <XpBar {...s.rank} name={s.rank.name} />
      <section>
        <H2>Ranks</H2>
        <ol className="mt-2 flex flex-col">
          {RANKS.map((r) => {
            const current = r.name === s.rank.name
            return (
              <li
                key={r.name}
                aria-current={current || undefined}
                className={`flex min-h-12 items-center justify-between border-b border-line text-[16px] ${
                  current ? 'font-bold text-jacaranda' : s.xp >= r.xp ? '' : 'text-muted'
                }`}
              >
                <span>{r.name}</span>
                <span>{r.xp} XP</span>
              </li>
            )
          })}
        </ol>
      </section>
      <Handoff
        data={progress.data}
        error={progress.error}
        onRetry={() => void progress.refetch()}
        skeleton={<Bone className="h-40 w-full rounded-2xl" />}
        label="XP by week"
      >
        {(p) => <XpByWeek weeks={p.xpByWeek} />}
      </Handoff>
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
