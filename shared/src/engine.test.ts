import { describe, expect, it } from 'vitest'
import type { SessionLog } from './types.js'
import { SCHEDULE, dayNumber, today, weekOf } from './plan.js'
import { checkInResult, isWeekComplete, potTotal, rankFor, totalXp, xpEvents } from './engine.js'

const done = (id: string): SessionLog => ({
  id,
  status: 'done',
  date: '2026-12-24',
  source: 'manual',
  verified: false,
})
const missed = (id: string, reason: SessionLog['reason']): SessionLog => ({
  ...done(id),
  status: 'missed',
  reason,
})
const all = SCHEDULE.map((s) => done(s.id))
const none = { walks: [], performances: [], bossWins: [] }
const count = (k: string) => SCHEDULE.filter((s) => s.kind.startsWith(k)).length

describe('schedule', () => {
  it('has 29 sessions with unique ids', () => {
    expect(SCHEDULE).toHaveLength(29)
    expect(new Set(SCHEDULE.map((s) => s.id)).size).toBe(29)
    expect([count('strength'), count('cardio'), count('home'), count('adventure')]).toEqual([11, 6, 6, 6])
  })
  it('starts and ends on the right days', () => {
    expect([dayNumber('2026-12-23'), dayNumber('2027-01-12'), dayNumber('2027-01-31')]).toEqual([1, 21, 40])
    expect([weekOf('2026-12-29'), weekOf('2026-12-30'), weekOf('2027-02-01')]).toEqual([1, 2, null])
  })
  it('uses the local date just after midnight', () => {
    expect(today(new Date(2026, 11, 24, 0, 30))).toBe('2026-12-24')
  })
})

describe('xp', () => {
  it('gives 965 for a perfect season without extras', () => {
    expect(totalXp({ logs: all, ...none })).toBe(965)
  })
  it('does not pay twice for a repeated log', () => {
    expect(totalXp({ logs: [...all, ...all], ...none })).toBe(965)
  })
  it('treats the first result as a baseline', () => {
    const p = (id: string, value: number, date: string) => ({ id, metric: 'plank', value, date })
    const performances = [p('a', 35, '2026-12-23'), p('b', 45, '2027-01-07'), p('c', 55, '2027-01-08')]
    expect(totalXp({ logs: [], ...none, performances })).toBe(15)
    expect(totalXp({ logs: [], ...none, performances, bossWins: [{ week: 3, metric: 'plank' }] })).toBe(15)
  })
  it('ranks at the thresholds', () => {
    expect([99, 100, 465, 1000].map((x) => rankFor(x).rank.name)).toEqual([
      'Rookie',
      'Contender',
      'Athlete',
      'Champion',
    ])
    expect(rankFor(395).toNext).toBe(55)
  })
})

describe('missed sessions', () => {
  const week1 = SCHEDULE.filter((s) => s.week === 1).map((s) => s.id)
  const withMiss = (r: SessionLog['reason']) => [...week1.slice(1).map(done), missed(week1[0], r)]
  it('keeps the bonus for an excused miss only', () => {
    expect(isWeekComplete(1, withMiss('ill'))).toBe(true)
    expect(isWeekComplete(1, withMiss('bored'))).toBe(false)
    expect(xpEvents({ logs: withMiss('bored'), ...none }).some((e) => e.id === 'bonus-w1')).toBe(false)
  })
  it('charges the pot only without a good reason', () => {
    expect([potTotal(withMiss('bored')), potTotal(withMiss('ill')), potTotal(withMiss('sore'))]).toEqual([
      100, 0, 0,
    ])
  })
  it('decides the next level', () => {
    expect(checkInResult(1, withMiss('ill'), 'right')).toBe('pause')
    expect(checkInResult(1, withMiss('bored'), 'hard')).toBe('repeat')
    expect(checkInResult(1, withMiss('bored'), 'right')).toBe('advance')
    expect(checkInResult(1, [done(week1[0])], 'easy')).toBe('repeat')
  })
})
