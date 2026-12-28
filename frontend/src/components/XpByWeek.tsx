import type { ProgressData } from '@project80/shared'
import { H2 } from './ui'

export function XpByWeek({ weeks }: { weeks: ProgressData['xpByWeek'] }) {
  return (
    <section>
      <H2>XP by week</H2>
      <ol className="mt-2 flex h-32 items-end gap-2" aria-label="XP earned each week">
        {weeks.map((w) => (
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
  )
}
