import type { DateStr, ScheduledSession, SessionKind, Week } from './types.js'

export const START: DateStr = '2026-12-23'
export const END: DateStr = '2027-01-31'
export const TOTAL_DAYS = 40

/** Local calendar date. Never use toISOString() for this. */
export function today(now = new Date()): DateStr {
  const p = (n: number) => String(n).padStart(2, '0')
  return `${now.getFullYear()}-${p(now.getMonth() + 1)}-${p(now.getDate())}`
}

function utc(d: DateStr): number {
  const [y, m, day] = d.split('-').map(Number)
  return Date.UTC(y, m - 1, day)
}

export function addDays(d: DateStr, n: number): DateStr {
  return new Date(utc(d) + n * 86_400_000).toISOString().slice(0, 10) // safe: UTC in, UTC out
}

/** 1 on 23 December, 40 on 31 January. */
export function dayNumber(d: DateStr): number {
  return Math.round((utc(d) - utc(START)) / 86_400_000) + 1
}

export function weekOf(d: DateStr): Week | null {
  const day = dayNumber(d)
  return day < 1 || day > TOTAL_DAYS ? null : (Math.ceil(day / 7) as Week)
}

const BY_WEEKDAY: Partial<Record<number, SessionKind>> = {
  1: 'strengthA',
  2: 'cardio',
  4: 'strengthB',
  5: 'home',
  6: 'adventure',
}
const FINAL_RUN: DateStr = '2027-01-27'

export const SCHEDULE: ScheduledSession[] = Array.from({ length: TOTAL_DAYS }, (_, i) =>
  addDays(START, i),
).flatMap((date) => {
  const kind = date === FINAL_RUN ? 'cardio' : BY_WEEKDAY[new Date(utc(date)).getUTCDay()]
  const week = weekOf(date)
  return kind && week ? [{ id: `w${week}-${kind}`, week, date, kind }] : []
})

export const RUNS: Record<Week, { jog: number; walk: number; rounds: number }> = {
  1: { jog: 0, walk: 20, rounds: 1 },
  2: { jog: 1, walk: 2, rounds: 8 },
  3: { jog: 2, walk: 2, rounds: 7 },
  4: { jog: 3, walk: 2, rounds: 6 },
  5: { jog: 5, walk: 2, rounds: 5 },
  6: { jog: 20, walk: 0, rounds: 1 },
}

export const EXERCISES = {
  strengthA: [
    'Dumbbell bench press',
    'Lat pulldown',
    'Shoulder press',
    'Seated cable row',
    'Bicep curls',
    'Tricep pushdowns',
  ],
  strengthB: ['Goblet squats', 'Romanian deadlifts', 'Leg press', 'Leg curls', 'Calf raises', 'Planks'],
  home: [
    '10 push-ups',
    '15 bodyweight squats',
    '10 reverse lunges per leg',
    '20-second plank',
    '30 seconds marching or step-ups',
  ],
} as const
