import { describe, expect, it } from 'vitest'
import { badges } from './badges.js'
import { judgeBoss } from './bosses.js'
import { isCheckInOpen, unfinishedSessions } from './checkin.js'
import { formatShort, isDateStr, localNow } from './clock.js'
import { totalXp } from './engine.js'
import { SCHEDULE } from './plan.js'
import { adjustmentFor, performancesFromLogs, weightAdvice, type LoggedSession } from './sessions.js'
import type { BodyEntry } from './types.js'
import { forecastEnd, losingTooFast, weeklyAverages } from './weight.js'
import { levelForWeek, runSegments, volumeFor, weekRange } from './weeks.js'

const log = (id: string, date: string, extra: Partial<LoggedSession> = {}): LoggedSession => ({
  id,
  status: 'done',
  date,
  source: 'manual',
  verified: false,
  ...extra,
})

describe('clock', () => {
  it('reads the date in the player time zone, not the server one', () => {
    // 23:30 UTC on 23 Dec is already 24 Dec in South Africa.
    const now = new Date(Date.UTC(2026, 11, 23, 23, 30))
    expect(localNow('Africa/Johannesburg', now)).toEqual({ date: '2026-12-24', hour: 1 })
    expect(localNow('UTC', now)).toEqual({ date: '2026-12-23', hour: 23 })
  })
  it('accepts only real dates', () => {
    expect(['2027-01-31', '2027-02-30', '2027-1-1', 'nope'].map(isDateStr)).toEqual([
      true,
      false,
      false,
      false,
    ])
    expect(formatShort('2027-01-12')).toBe('Tue 12 Jan')
  })
})

describe('weeks and levels', () => {
  it('ends week 6 with the campaign', () => {
    expect(weekRange(1)).toEqual({ start: '2026-12-23', end: '2026-12-29' })
    expect(weekRange(6)).toEqual({ start: '2027-01-27', end: '2027-01-31' })
  })
  it('moves the week 6 run to Wednesday 27 January', () => {
    expect(SCHEDULE.find((s) => s.id === 'w6-cardio')?.date).toBe('2027-01-27')
  })
  it('raises the level only after an advance', () => {
    const checkIns = [
      { week: 1, result: 'advance' },
      { week: 2, result: 'repeat' },
      { week: 3, result: 'pause' },
    ] as const
    expect([1, 2, 3, 4].map((w) => levelForWeek(w as 1, [...checkIns]))).toEqual([1, 2, 2, 2])
  })
  it('builds the run with warm-up and cool-down', () => {
    const level3 = runSegments(3)
    expect(level3.reduce((s, x) => s + x.minutes, 0)).toBe(38)
    expect(level3.filter((s) => s.kind === 'jog')).toHaveLength(7)
    expect(runSegments(1).map((s) => s.kind)).toEqual(['warmup', 'walk', 'cooldown'])
  })
  it('drops to two sets after a sore week', () => {
    const sore = [log('w4-home', '2027-01-15', { status: 'missed', reason: 'sore' })]
    expect(volumeFor(4, 5, [])).toEqual({ sets: 3, rounds: 3 })
    expect(volumeFor(4, 5, sore)).toEqual({ sets: 2, rounds: 2 })
  })
  it('tells the next session of the same type what changed', () => {
    const bored = [log('w2-home', '2027-01-01', { status: 'missed', reason: 'bored' })]
    const w3home = SCHEDULE.find((s) => s.id === 'w3-home')!
    const w3cardio = SCHEDULE.find((s) => s.id === 'w3-cardio')!
    expect(adjustmentFor(w3home, bored)).toMatch(/outdoors/)
    expect(adjustmentFor(w3cardio, bored)).toBeNull()
  })
})

describe('records from logs', () => {
  const sets = (exercise: string, kg: number, ...reps: number[]) =>
    reps.map((r) => ({ exercise, kg, reps: r }))
  it('derives one performance per exercise per log, with planks in seconds', () => {
    const p = performancesFromLogs([
      log('w1-strengthB', '2026-12-24', {
        sets: [...sets('Goblet squats', 10, 10, 12), ...sets('Planks', 0, 30, 40)],
      }),
    ])
    expect(p.map((x) => [x.metric, x.value])).toEqual([
      ['Goblet squats', 14],
      ['plank', 40],
    ])
  })
  it('pays a strength record once per week, after the baseline', () => {
    const logs = [
      log('w1-strengthB', '2026-12-24', { sets: sets('Goblet squats', 10, 10) }),
      log('w2-strengthB', '2026-12-31', { sets: sets('Goblet squats', 12, 10) }),
    ]
    const performances = performancesFromLogs(logs)
    expect(totalXp({ logs, walks: [], performances, bossWins: [] })).toBe(25 + 25 + 15)
  })
  it('suggests more weight only when every set reached 12', () => {
    const logs = [log('w1-strengthA', '2026-12-28', { sets: sets('Lat pulldown', 30, 12, 12) })]
    expect(weightAdvice('Lat pulldown', logs).addWeight).toBe(true)
    const mixed = [log('w1-strengthA', '2026-12-28', { sets: sets('Lat pulldown', 30, 12, 11) })]
    expect(weightAdvice('Lat pulldown', mixed).addWeight).toBe(false)
    expect(weightAdvice('Lat pulldown', logs, '2026-12-28').lastSets).toEqual([])
  })
})

describe('bosses', () => {
  const ctx = {
    logs: [],
    baseline: { weight: 90, waist: 100, plank: 30, pushUps: 10 },
    performances: [{ id: 'b', metric: 'plank', value: 30, date: '2026-12-23' }],
  }
  it('needs a 45 minute walk in week 1', () => {
    expect(judgeBoss(1, { type: 'walk', minutes: 44 }, ctx).won).toBe(false)
    expect(judgeBoss(1, { type: 'walk', minutes: 45 }, ctx).won).toBe(true)
  })
  it('needs a timed run with no skipped intervals in week 2', () => {
    const run = (skipped: number) => [
      log('w2-cardio', '2027-01-05', { details: { intervalsSkipped: skipped } }),
    ]
    expect(judgeBoss(2, { type: 'intervals' }, { ...ctx, logs: run(1) }).won).toBe(false)
    expect(judgeBoss(2, { type: 'intervals' }, { ...ctx, logs: run(0) }).won).toBe(true)
  })
  it('must beat the plank record, not match it', () => {
    expect(judgeBoss(3, { type: 'plank', seconds: 30 }, ctx).won).toBe(false)
    expect(judgeBoss(3, { type: 'plank', seconds: 31 }, ctx)).toMatchObject({
      won: true,
      performances: [{ metric: 'plank', value: 31 }],
    })
  })
  it('counts the final boss on three of four measures', () => {
    expect(judgeBoss(6, { type: 'final', weight: 89, waist: 99, plank: 31, pushUps: 10 }, ctx).won).toBe(true)
    expect(judgeBoss(6, { type: 'final', weight: 89, waist: 100, plank: 30, pushUps: 11 }, ctx).won).toBe(
      false,
    )
    expect(
      judgeBoss(6, { type: 'final', weight: 1, waist: 1, plank: 99, pushUps: 99 }, { ...ctx, baseline: null })
        .won,
    ).toBe(false)
  })
  it('refuses an attempt of the wrong type', () => {
    expect(judgeBoss(3, { type: 'walk', minutes: 60 }, ctx).won).toBe(false)
  })
})

describe('weight', () => {
  const w = (date: string, value: number): BodyEntry => ({ id: date, date, type: 'weight', value })
  it('averages by campaign week and forecasts from two weeks', () => {
    const one = weeklyAverages([w('2026-12-23', 90), w('2026-12-25', 89)])
    expect(one).toEqual([{ week: 1, average: 89.5, entries: 2 }])
    expect(forecastEnd(one)).toBeNull()
    const two = weeklyAverages([w('2026-12-23', 90), w('2026-12-30', 89.5)])
    expect(forecastEnd(two)).toBe(87.5)
  })
  it('warns after two weeks of losing more than 1 kg', () => {
    const fast = weeklyAverages([w('2026-12-23', 90), w('2026-12-30', 88.8), w('2027-01-06', 87.6)])
    const slow = weeklyAverages([w('2026-12-23', 90), w('2026-12-30', 88.8), w('2027-01-06', 88.2)])
    expect([losingTooFast(fast), losingTooFast(slow)]).toEqual([true, false])
  })
})

describe('check-in', () => {
  it('opens on the evening of the last day of the week', () => {
    expect(isCheckInOpen(1, { date: '2026-12-29', hour: 16 })).toBe(false)
    expect(isCheckInOpen(1, { date: '2026-12-29', hour: 17 })).toBe(true)
    expect(isCheckInOpen(6, { date: '2027-01-31', hour: 18 })).toBe(true)
  })
  it('asks about every session that is not done', () => {
    expect(unfinishedSessions(1, [log('w1-cardio', '2026-12-29')]).map((s) => s.id)).toEqual([
      'w1-strengthB',
      'w1-home',
      'w1-adventure',
      'w1-strengthA',
    ])
  })
})

describe('badges', () => {
  const none = { performances: [], weeklyWeights: [], targetWeight: 80 }
  const byId = (b: ReturnType<typeof badges>) => Object.fromEntries(b.map((x) => [x.id, x]))
  it('awards First Blood and Consistency with their dates', () => {
    const logs = [
      log('w1-strengthB', '2026-12-24'),
      log('w1-home', '2026-12-25'),
      log('w1-adventure', '2026-12-26'),
    ]
    const b = byId(badges({ logs, ...none }))
    expect(b['first-blood']).toMatchObject({ earned: true, earnedOn: '2026-12-24' })
    expect(b.consistency).toMatchObject({ earned: true, earnedOn: '2026-12-26' })
    expect(b.unstoppable.earned).toBe(false)
  })
  it('awards Legendary at the target weekly average, never for a single morning', () => {
    const b = byId(badges({ logs: [], ...none, weeklyWeights: [{ week: 5, average: 80, entries: 3 }] }))
    expect(b.legendary.earned).toBe(true)
  })
  it('counts strength sessions toward Iron Will across the season', () => {
    const logs = SCHEDULE.filter((s) => s.kind.startsWith('strength')).map((s) => log(s.id, s.date))
    expect(byId(badges({ logs, ...none }))['iron-will'].progress).toEqual({ current: 11, target: 20 })
  })
})

describe('plan lines for the Today reminder', () => {
  it('lists exercises with sets, the circuit by rounds, and the run by intervals', async () => {
    const { planItems, planSummary } = await import('./weeks.js')
    expect(planItems('strengthB', 4, { sets: 3, rounds: 3 })[0]).toEqual({
      label: 'Goblet squats',
      detail: '3 × 10–12',
    })
    expect(planItems('strengthB', 4, { sets: 3, rounds: 3 }).at(-1)).toEqual({
      label: 'Planks',
      detail: '3 × hold',
    })
    expect(planItems('home', 1, { sets: 2, rounds: 2 })).toHaveLength(5)
    expect(planItems('cardio', 3, { sets: 2, rounds: 2 })).toEqual([
      { label: 'Warm-up walk', detail: '5 min' },
      { label: '2 min jog, 2 min walk', detail: '× 7' },
      { label: 'Cool-down walk', detail: '5 min' },
    ])
    expect(planSummary('home', 4, { sets: 3, rounds: 3 })).toBe('Five-move circuit, 3 rounds')
  })
})
