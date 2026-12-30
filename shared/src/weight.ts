import { STANDARD, weekOf } from './plan.js'
import type { BodyEntry, Campaign, Week } from './types.js'

export interface WeeklyAverage {
  week: Week
  average: number
  entries: number
}

const round1 = (n: number) => Math.round(n * 10) / 10

/** Progress is judged on weekly averages only, never on a single morning. */
export function weeklyAverages(
  entries: BodyEntry[],
  type: BodyEntry['type'] = 'weight',
  campaign: Campaign = STANDARD,
): WeeklyAverage[] {
  const byWeek = new Map<Week, number[]>()
  for (const e of entries) {
    const week = e.type === type ? weekOf(e.date, campaign) : null
    if (week) byWeek.set(week, [...(byWeek.get(week) ?? []), e.value])
  }
  return [...byWeek.entries()]
    .sort(([a], [b]) => a - b)
    .map(([week, values]) => ({
      week,
      average: round1(values.reduce((s, v) => s + v, 0) / values.length),
      entries: values.length,
    }))
}

/**
 * An estimate of the week 6 average, from a straight line through the weekly averages.
 * Only shown once two weekly averages exist.
 */
export function forecastEnd(averages: WeeklyAverage[]): number | null {
  if (averages.length < 2) return null
  const n = averages.length
  const mx = averages.reduce((s, a) => s + a.week, 0) / n
  const my = averages.reduce((s, a) => s + a.average, 0) / n
  const sxx = averages.reduce((s, a) => s + (a.week - mx) ** 2, 0)
  const slope = averages.reduce((s, a) => s + (a.week - mx) * (a.average - my), 0) / sxx
  return round1(my + slope * (6 - mx))
}

/**
 * True when the average fell by more than 1 kg a week for two weeks running.
 * The app then says this is faster than planned and suggests eating a little more. It never rewards it.
 */
export function losingTooFast(averages: WeeklyAverage[]): boolean {
  let streak = 0
  for (let i = 1; i < averages.length; i++) {
    const consecutive = averages[i].week === averages[i - 1].week + 1
    const drop = averages[i - 1].average - averages[i].average
    streak = consecutive && drop > 1 ? streak + 1 : 0
    if (streak >= 2) return true
  }
  return false
}
