import { Handoff } from '../components/motion/Handoff'
import { CampaignSkeleton } from '../components/skeletons'
import {
  CHECK_IN_RESULT_TEXT,
  MISS_REASONS,
  formatShort,
  type GameState,
  type SessionSummary,
  type WeekSummary,
} from '@project80/shared'
import { useGameState } from '../api/queries'
import { LockedRow, TapCard } from '../components/TapCard'
import { H1, Page } from '../components/ui'
import { formatDayMonth, sessionPath } from '../lib/format'
import { useOpenSections } from '../lib/useOpenSections'

export function Campaign() {
  const state = useGameState()
  return (
    <Page tone="warm" nav>
      <Handoff
        data={state.data}
        error={state.error}
        onRetry={() => void state.refetch()}
        skeleton={<CampaignSkeleton />}
        label="the campaign"
      >
        {(s) => <Map s={s} />}
      </Handoff>
    </Page>
  )
}

function daysLeft(s: GameState): string {
  const left = 40 - s.dayNumber
  if (s.dayNumber < 1) return 'The campaign has not started yet'
  if (left <= 0) return 'The campaign is over'
  return `${left} day${left === 1 ? '' : 's'} to ${formatDayMonth(s.campaign.end)}`
}

const STATUS_STYLE: Record<WeekSummary['status'], string> = {
  done: 'bg-jacaranda text-white',
  current: 'bg-gold text-ink',
  ahead: 'bg-white text-muted border-2 border-line',
}

function Map({ s }: { s: GameState }) {
  const current = s.weeks.find((w) => w.status === 'current')?.week ?? 1
  const sections = useOpenSections<number>('p80-campaign-open', [current])
  return (
    <div className="flex flex-col gap-4 px-5 pt-6 pb-8">
      <div>
        <H1>{s.campaign.plan === 'yoga' ? 'Yoga and walking' : 'Season 1'}</H1>
        <p className="mt-1 text-[16px] text-muted">
          {daysLeft(s)}. {s.doneSessions} of {s.totalSessions} sessions done.
        </p>
      </div>
      <ol className="flex flex-col gap-3">
        {s.weeks.map((w) => (
          <li key={w.week}>
            <WeekCard w={w} open={sections.isOpen(w.week)} onToggle={() => sections.toggle(w.week)} />
          </li>
        ))}
      </ol>
    </div>
  )
}

function SessionRow({ s }: { s: SessionSummary }) {
  if (s.state === 'upcoming') {
    return (
      <LockedRow aside={<span className="text-[14px]">Opens {formatShort(s.date).slice(0, 3)}</span>}>
        {s.title}
      </LockedRow>
    )
  }
  const aside =
    s.state === 'done' ? (
      <span className="text-[15px] font-bold text-jacaranda">Done ✓</span>
    ) : s.state === 'missed' ? (
      <span className="text-[14px] text-ember">
        Missed: {s.log?.reason ? MISS_REASONS[s.log.reason].label.toLowerCase() : 'no reason'}
      </span>
    ) : (
      <span className="text-[14px] font-semibold text-muted">+{s.xp} XP</span>
    )
  return (
    <TapCard to={sessionPath(s)} aside={aside}>
      {s.title}
    </TapCard>
  )
}

function WeekCard({ w, open, onToggle }: { w: WeekSummary; open: boolean; onToggle: () => void }) {
  const panel = `week-${w.week}-sessions`
  return (
    <section
      className={`rounded-[20px] bg-white ${w.status === 'current' ? 'border-2 border-gold' : 'border border-line'}`}
      aria-labelledby={`week-${w.week}-title`}
    >
      <h2 id={`week-${w.week}-title`}>
        <button
          type="button"
          aria-expanded={open}
          aria-controls={panel}
          onClick={onToggle}
          className="pressable flex w-full items-center gap-3 rounded-[20px] p-4 text-left"
        >
          <span
            className={`font-display flex h-12 w-12 shrink-0 items-center justify-center rounded-full text-[24px] font-extrabold ${STATUS_STYLE[w.status]}`}
          >
            {w.week}
          </span>
          <span className="min-w-0 flex-1">
            <span className="font-display block text-[24px] leading-tight font-bold">{w.name}</span>
            <span className="block text-[14px] text-muted">
              {formatShort(w.start)} to {formatShort(w.end)} · {w.doneCount} of {w.sessions.length} done
            </span>
          </span>
          <svg
            aria-hidden="true"
            width="22"
            height="22"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.5"
            strokeLinecap="round"
            className={`shrink-0 text-muted transition-transform ${open ? 'rotate-180' : ''}`}
          >
            <path d="m6 9 6 6 6-6" />
          </svg>
        </button>
      </h2>
      {open && (
        <div id={panel} className="flex flex-col gap-2 px-4 pb-4">
          <p className="text-[14px] text-muted">
            Level {w.level} · Effort {w.effort}
          </p>
          <ul className="flex flex-col gap-2">
            {w.sessions.map((s) => (
              <li key={s.id}>
                <SessionRow s={s} />
              </li>
            ))}
          </ul>
          {w.status !== 'ahead' ? (
            <TapCard
              to={`/boss/${w.week}`}
              aside={
                <span className="text-[14px] font-semibold text-ember">
                  {w.boss.won ? 'Defeated' : '+15 XP'}
                </span>
              }
            >
              <span className="font-semibold text-ember">Boss:</span> {w.boss.name}
            </TapCard>
          ) : (
            <LockedRow>Boss: {w.boss.name}</LockedRow>
          )}
          {w.checkIn ? (
            <TapCard
              to={`/check-in/${w.week}`}
              aside={
                <span className="text-[14px] text-muted">{CHECK_IN_RESULT_TEXT[w.checkIn.result].title}</span>
              }
            >
              Check-in
            </TapCard>
          ) : w.checkInOpen ? (
            <TapCard
              to={`/check-in/${w.week}`}
              aside={<span className="text-[14px] font-semibold text-jacaranda">Open now</span>}
            >
              Check-in
            </TapCard>
          ) : (
            <LockedRow
              aside={<span className="text-[14px]">Opens {formatShort(w.end).slice(0, 3)} evening</span>}
            >
              Check-in
            </LockedRow>
          )}
        </div>
      )}
    </section>
  )
}
