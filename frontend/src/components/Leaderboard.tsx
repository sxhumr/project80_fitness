import { Link } from 'react-router'
import type { LeaderboardRow } from '@project80/shared'
import { useLeaderboard, useMe } from '../api/queries'
import { positions } from '../lib/positions'
import { Bone, Handoff } from './motion/Handoff'
import { Empty, H2, Status } from './ui'

export function Leaderboard() {
  const q = useLeaderboard()
  const me = useMe().data
  return (
    <section className="flex flex-col gap-3">
      <H2>Leaderboard</H2>
      <Handoff
        data={q.data}
        error={q.error}
        onRetry={() => void q.refetch()}
        skeleton={<RowsSkeleton />}
        label="leaderboard"
      >
        {(rows) => <Rows rows={rows} myName={me?.showOnLeaderboard ? me.displayName : null} />}
      </Handoff>
      {q.data && q.isError && <Status kind="error">Could not refresh. Trying again.</Status>}
      {me && !me.showOnLeaderboard && (
        <p className="text-[15px] text-muted">
          You are not on the leaderboard.{' '}
          <Link to="/settings" className="font-semibold text-jacaranda underline">
            Join in Settings
          </Link>
        </p>
      )}
    </section>
  )
}

function Rows({ rows, myName }: { rows: LeaderboardRow[]; myName: string | null }) {
  if (rows.length === 0) return <Empty title="Nobody here yet">Players choose to appear in Settings.</Empty>
  const places = positions(rows)
  return (
    // Names are unique, so they key the rows. Scroll anchoring is off: it would follow a row that moves.
    <ol className="flex flex-col gap-2 [overflow-anchor:none]" aria-label="Players by XP">
      {rows.map((row, i) => {
        const mine = row.name === myName
        return (
          <li
            key={row.name}
            aria-current={mine || undefined}
            className={`flex h-16 items-center gap-3 rounded-2xl border-2 px-3 ${
              mine ? 'border-jacaranda bg-lilac' : 'border-line bg-white'
            }`}
          >
            <span className="w-8 shrink-0 text-center font-display text-[24px] font-extrabold">
              <span className="sr-only">Position </span>
              {places[i]}
            </span>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-[17px] leading-tight font-bold">{row.name}</span>
              <span className="block text-[14px] text-muted">{row.status}</span>
            </span>
            <span className="shrink-0 font-semibold tabular-nums">{row.xp} XP</span>
          </li>
        )
      })}
    </ol>
  )
}

function RowsSkeleton() {
  return (
    <div className="flex flex-col gap-2">
      {Array.from({ length: 5 }, (_, i) => (
        <Bone key={i} className="h-16 w-full rounded-2xl" />
      ))}
    </div>
  )
}
