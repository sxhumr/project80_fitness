import type { DayCell } from '@project80/shared'
import { Link } from 'react-router'
import { sessionPath } from '../lib/format'

function cellStyle(d: DayCell): string {
  if (!d.session) return 'bg-lilac/60 text-muted'
  if (d.session.state === 'done') return 'bg-jacaranda text-white'
  if (d.session.state === 'missed') return 'bg-white text-ember border-2 border-ember/40'
  if (d.isToday) return 'bg-gold text-ink'
  return 'bg-white text-jacaranda border-2 border-line'
}

function cellText(d: DayCell): string {
  if (!d.session) return 'Rest'
  if (d.session.state === 'done') return '✓'
  if (d.session.state === 'missed') return '–'
  return `+${d.session.xp}`
}

function describe(d: DayCell): string {
  if (!d.session) return `${d.weekday}: rest`
  return `${d.weekday}: ${d.session.title}, ${d.session.state === 'open' ? 'to do' : d.session.state}`
}

export function WeekStrip({ days }: { days: DayCell[] }) {
  return (
    <ol className="grid grid-cols-7 gap-1.5" aria-label="This week">
      {days.map((d) => {
        const inner = (
          <>
            <span
              className={`mb-1 flex h-[38px] items-center justify-center rounded-xl text-[13px] font-bold ${cellStyle(d)}`}
            >
              {cellText(d)}
            </span>
            <span className={d.isToday ? 'text-ink' : undefined}>{d.weekday}</span>
          </>
        )
        return (
          <li key={d.date} className="text-center text-[13px] font-semibold text-muted">
            {d.session && d.session.state !== 'upcoming' ? (
              <Link to={sessionPath(d.session)} aria-label={describe(d)} className="block min-h-12">
                {inner}
              </Link>
            ) : (
              <span aria-label={describe(d)} className="block">
                {inner}
              </span>
            )}
          </li>
        )
      })}
    </ol>
  )
}
