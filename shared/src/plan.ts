import type { Campaign, DateStr, PlanId, ScheduledSession, SessionKind, Week } from './types.js'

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

/** 1 on the campaign's first day, 40 on its last. */
export function dayNumber(d: DateStr, campaign: Pick<Campaign, 'start'> = { start: START }): number {
  return Math.round((utc(d) - utc(campaign.start)) / 86_400_000) + 1
}

export function weekOf(d: DateStr, campaign: Pick<Campaign, 'start'> = { start: START }): Week | null {
  const day = dayNumber(d, campaign)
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

/** The original plan, on its fixed dates. */
export const STANDARD: Campaign = { plan: 'standard', start: START, end: END, schedule: SCHEDULE }

/**
 * The yoga plan by day of the campaign week, so it can start on any date. Days 3 and 6 are rest days. Week 6
 * has only five days, which leaves 29 sessions and the same XP on offer as the standard plan.
 */
const YOGA_WEEK: (SessionKind | null)[] = [
  'yogaFlow',
  'walk',
  null,
  'longWalk',
  'yogaRestore',
  null,
  'yogaBalance',
]

/** The standard plan has fixed dates, so only the yoga plan uses the start date. */
export function campaignFor(plan: PlanId, start: DateStr = START): Campaign {
  if (plan === 'standard') return STANDARD
  const schedule = Array.from({ length: TOTAL_DAYS }, (_, i) => i).flatMap((i): ScheduledSession[] => {
    const kind = YOGA_WEEK[i % 7]
    const week = (Math.floor(i / 7) + 1) as Week
    return kind ? [{ id: `w${week}-${kind}`, week, date: addDays(start, i), kind }] : []
  })
  return { plan, start, end: addDays(start, TOTAL_DAYS - 1), schedule }
}

export const isYoga = (kind: SessionKind) => kind.startsWith('yoga')
export const isWalk = (kind: SessionKind) => kind === 'walk' || kind === 'longWalk'

/** Minutes for each walk by training level, with the easy first and last 5 minutes included. */
export const WALKS: Record<'walk' | 'longWalk', Record<Week, number>> = {
  walk: { 1: 20, 2: 20, 3: 25, 4: 25, 5: 30, 6: 20 },
  longWalk: { 1: 30, 2: 35, 3: 40, 4: 45, 5: 50, 6: 40 },
}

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
  yogaFlow: [
    'Cat-cow, 8 slow breaths',
    'Downward dog, 5 breaths',
    'Low lunge, 5 breaths per side',
    'Warrior II, 5 breaths per side',
    'Triangle, 5 breaths per side',
    'Cobra, 5 breaths',
    "Child's pose, 8 breaths",
  ],
  yogaBalance: [
    'Mountain pose, 5 breaths',
    'Chair pose, 5 breaths',
    'Tree pose, 5 breaths per side',
    'Warrior I, 5 breaths per side',
    'Side angle, 5 breaths per side',
    'Bridge pose, 5 breaths',
    'Seated forward fold, 8 breaths',
  ],
  yogaRestore: [
    "Child's pose, 2 minutes",
    'Supine twist, 1 minute per side',
    'Butterfly pose, 2 minutes',
    'Happy baby, 1 minute',
    'Legs up the wall, 5 minutes',
    'Savasana, 5 minutes',
  ],
} as const
