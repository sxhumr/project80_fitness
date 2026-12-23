import { dayNumber, weekRange, type BodyEntry, type WeeklyAverage } from '@project80/shared'

const W = 350
const H = 214
const LEFT = 34
const RIGHT = 340
const TOP = 20
const BOTTOM = 180

/**
 * Daily weights as faint dots, weekly averages as the line that matters, the goal in ember and the
 * forecast dashed. Drawn by hand: one small SVG does not need a chart library.
 */
export function WeightChart({
  entries,
  weekly,
  target,
  forecast,
}: {
  entries: BodyEntry[]
  weekly: WeeklyAverage[]
  target: number | null
  forecast: number | null
}) {
  const values = [
    ...entries.map((e) => e.value),
    ...(target !== null ? [target] : []),
    ...(forecast !== null ? [forecast] : []),
  ]
  const lo = Math.floor(Math.min(...values) - 0.5)
  const hi = Math.ceil(Math.max(...values) + 0.5)
  const x = (day: number) => LEFT + ((day - 1) / 39) * (RIGHT - LEFT)
  const y = (v: number) => TOP + ((hi - v) / (hi - lo || 1)) * (BOTTOM - TOP)
  const mid = (week: WeeklyAverage['week']) => {
    const { start, end } = weekRange(week)
    return (dayNumber(start) + dayNumber(end)) / 2
  }
  const line = weekly.map((a) => `${x(mid(a.week))},${y(a.average)}`).join(' ')
  const last = weekly.at(-1)
  const ticks = [...new Set([hi, Math.round((hi + lo) / 2), lo])]

  const label = `Weekly average weight${weekly.length ? `: ${weekly.map((a) => `week ${a.week} ${a.average} kg`).join(', ')}` : ''}${
    forecast !== null ? `. Estimated ${forecast} kg by 31 January` : ''
  }${target !== null ? `. Goal ${target} kg` : ''}.`

  return (
    <svg role="img" aria-label={label} viewBox={`0 0 ${W} ${H}`} className="w-full">
      <g fontSize="13" fill="#5F5880">
        {ticks.map((t) => (
          <text key={t} x="0" y={y(t) + 4}>
            {t}
          </text>
        ))}
        <text x={LEFT} y="206">
          23 Dec
        </text>
        <text x={x(21)} y="206" textAnchor="middle">
          12 Jan
        </text>
        <text x={RIGHT} y="206" textAnchor="end">
          31 Jan
        </text>
      </g>
      {target !== null && (
        <>
          <line x1={LEFT} x2={RIGHT} y1={y(target)} y2={y(target)} stroke="#B5330F" strokeWidth="2" />
          <text x={LEFT} y={y(target) - 6} fontSize="14" fontWeight="700" fill="#B5330F">
            Goal {target} kg
          </text>
        </>
      )}
      <g fill="#BFB1EC">
        {entries.map((e) => (
          <circle key={e.date} cx={x(dayNumber(e.date))} cy={y(e.value)} r="4" />
        ))}
      </g>
      {weekly.length > 1 && (
        <polyline points={line} fill="none" stroke="#5B3FB8" strokeWidth="3" strokeLinejoin="round" />
      )}
      {last && forecast !== null && (
        <>
          <line
            x1={x(mid(last.week))}
            y1={y(last.average)}
            x2={RIGHT}
            y2={y(forecast)}
            stroke="#5B3FB8"
            strokeWidth="2"
            strokeDasharray="6 6"
          />
          <text x={RIGHT} y={y(forecast) - 8} textAnchor="end" fontSize="14" fontWeight="700" fill="#5B3FB8">
            {forecast}
          </text>
        </>
      )}
      {weekly.map((a) => (
        <circle
          key={a.week}
          cx={x(mid(a.week))}
          cy={y(a.average)}
          r="6"
          fill="#5B3FB8"
          stroke="#FFFFFF"
          strokeWidth="2"
        />
      ))}
    </svg>
  )
}
