import { Link } from 'react-router'
import {
  CHECK_IN_RESULT_TEXT,
  MISS_REASONS,
  formatShort,
  type GameState,
  type WeekSummary,
} from '@project80/shared'
import { useGameState } from '../api/queries'
import { TabBar } from '../components/TabBar'
import { ErrorState, H1, Loading, Page } from '../components/ui'
import { sessionPath } from '../lib/format'

export function Campaign() {
  const state = useGameState()
  return (
    <Page tone="warm">
      {state.isPending ? (
        <Loading />
      ) : state.isError ? (
        <ErrorState error={state.error} onRetry={() => void state.refetch()} />
      ) : (
        <Map s={state.data} />
      )}
      <TabBar />
    </Page>
  )
}

function daysLeft(s: GameState): string {
  const left = 40 - s.dayNumber
  if (s.dayNumber < 1) return 'The campaign has not started yet'
  if (left <= 0) return 'The campaign is over'
  return `${left} day${left === 1 ? '' : 's'} to 31 January`
}

const STATUS_STYLE: Record<WeekSummary['status'], string> = {
  done: 'bg-jacaranda text-white',
  current: 'bg-gold text-ink',
  ahead: 'bg-white text-muted border-2 border-line',
}

function Map({ s }: { s: GameState }) {
  return (
    <div className="flex flex-col gap-4 px-5 pt-6 pb-8">
      <div>
        <H1>Season 1</H1>
        <p className="mt-1 text-[16px] text-muted">
          {daysLeft(s)}. {s.doneSessions} of {s.totalSessions} sessions done.
        </p>
      </div>
      <ol className="flex flex-col gap-3">
        {s.weeks.map((w) => (
          <li key={w.week}>
            <WeekCard w={w} />
          </li>
        ))}
      </ol>
    </div>
  )
}

function WeekCard({ w }: { w: WeekSummary }) {
  const label = w.status === 'done' ? 'done' : w.status === 'current' ? 'this week' : 'ahead'
  return (
    <section
      className={`rounded-[20px] bg-white p-4 ${w.status === 'current' ? 'border-2 border-gold' : 'border border-line'}`}
      aria-label={`Week ${w.week}, ${label}`}
    >
      <div className="flex items-center gap-3">
        <span
          className={`font-display flex h-12 w-12 shrink-0 items-center justify-center rounded-full text-[24px] font-extrabold ${STATUS_STYLE[w.status]}`}
        >
          {w.week}
        </span>
        <div className="min-w-0">
          <h2 className="font-display text-[24px] leading-tight font-bold">{w.name}</h2>
          <p className="text-[14px] text-muted">
            {formatShort(w.start)} to {formatShort(w.end)} · Level {w.level} · Effort {w.effort}
          </p>
        </div>
      </div>
      <ul className="mt-3 flex flex-col">
        {w.sessions.map((s) => {
          const mark =
            s.state === 'done'
              ? '✓'
              : s.state === 'missed'
                ? `Missed: ${s.log?.reason ? MISS_REASONS[s.log.reason].label.toLowerCase() : 'no reason'}`
                : `+${s.xp} XP`
          const content = (
            <>
              <span>{s.title}</span>
              <span
                className={
                  s.state === 'done'
                    ? 'font-bold text-jacaranda'
                    : s.state === 'missed'
                      ? 'text-ember'
                      : 'text-muted'
                }
              >
                {mark}
              </span>
            </>
          )
          return (
            <li key={s.id}>
              {s.state === 'upcoming' ? (
                <span className="flex min-h-12 items-center justify-between text-[15px] text-muted">
                  {content}
                </span>
              ) : (
                <Link to={sessionPath(s)} className="flex min-h-12 items-center justify-between text-[15px]">
                  {content}
                </Link>
              )}
            </li>
          )
        })}
      </ul>
      <div className="mt-1 flex flex-wrap gap-x-4 text-[15px] font-semibold">
        {w.status !== 'ahead' && (
          <Link to={`/boss/${w.week}`} className="inline-flex min-h-12 items-center text-ember">
            {w.boss.won ? `${w.boss.name}: defeated` : `Boss: ${w.boss.name}`}
          </Link>
        )}
        {w.checkIn ? (
          <Link to={`/check-in/${w.week}`} className="inline-flex min-h-12 items-center text-jacaranda">
            Check-in: {CHECK_IN_RESULT_TEXT[w.checkIn.result].title.toLowerCase()}
          </Link>
        ) : (
          w.checkInOpen && (
            <Link to={`/check-in/${w.week}`} className="inline-flex min-h-12 items-center text-jacaranda">
              Check-in open
            </Link>
          )
        )}
      </div>
    </section>
  )
}
