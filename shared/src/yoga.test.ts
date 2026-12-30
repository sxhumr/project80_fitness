import { describe, expect, it } from 'vitest'
import { badges } from './badges.js'
import { bossFor, judgeBoss } from './bosses.js'
import { totalXp } from './engine.js'
import { buildImportPlan } from './health/plan.js'
import { STANDARD, SCHEDULE, campaignFor, dayNumber, weekOf } from './plan.js'
import type { SessionLog, Week } from './types.js'
import { WEEKS, planItems, planSummary, walkSegments, weekRange } from './weeks.js'

const yoga = campaignFor('yoga', '2027-01-04')
const done = (id: string, date: string, minutes?: number): SessionLog => ({
  id,
  date,
  minutes,
  status: 'done',
  source: 'manual',
  verified: false,
})
const all = yoga.schedule.map((s) => done(s.id, s.date, 50))
const none = { walks: [], performances: [], bossWins: [] }

describe('yoga plan', () => {
  it('is only yoga and walking, over 40 days from its own start', () => {
    const kinds = [...new Set(yoga.schedule.map((s) => s.kind))].sort()
    expect(kinds).toEqual(['longWalk', 'walk', 'yogaBalance', 'yogaFlow', 'yogaRestore'])
    expect([yoga.start, yoga.end]).toEqual(['2027-01-04', '2027-02-12'])
    expect([dayNumber('2027-01-04', yoga), dayNumber('2027-02-12', yoga)]).toEqual([1, 40])
    expect([weekOf('2027-01-03', yoga), weekOf('2027-02-12', yoga), weekOf('2027-02-13', yoga)]).toEqual([
      null,
      6,
      null,
    ])
    expect(weekRange(6, yoga)).toEqual({ start: '2027-02-08', end: '2027-02-12' })
    expect(new Set(yoga.schedule.map((s) => s.id)).size).toBe(yoga.schedule.length)
  })

  it('offers the same sessions and XP as the standard plan, which stays as it was', () => {
    expect(yoga.schedule).toHaveLength(29)
    expect(totalXp({ logs: all, ...none }, yoga)).toBe(965)
    expect(campaignFor('standard', '2027-01-04')).toBe(STANDARD)
    expect(STANDARD.schedule).toBe(SCHEDULE)
  })

  it('never asks for running or strength', () => {
    for (const s of yoga.schedule) {
      const text = JSON.stringify([
        planSummary(s.kind, s.week, { sets: 3, rounds: 3 }),
        planItems(s.kind, s.week, { sets: 3, rounds: 3 }),
      ])
      expect(text).not.toMatch(/jog|run|push-up|squat|dumbbell/i)
    }
    for (const w of WEEKS) {
      expect(['walk', 'hold']).toContain(bossFor(w, 'yoga').input)
      expect(walkSegments('walk', w).every((x) => x.minutes > 0)).toBe(true)
    }
  })

  it('judges a pose by its target', () => {
    const ctx = { performances: [], logs: [], baseline: null, plan: 'yoga' as const }
    const fight = (week: Week, seconds: number) => judgeBoss(week, { type: 'hold', seconds }, ctx)
    expect(fight(2, 29).won).toBe(false)
    expect(fight(2, 30)).toMatchObject({ won: true, performances: [{ metric: 'tree-pose', value: 30 }] })
    expect(fight(6, 59).won).toBe(false)
    expect(judgeBoss(1, { type: 'walk', minutes: 30 }, ctx).won).toBe(true)
  })

  it('can earn every badge that does not depend on weight', () => {
    const list = badges({
      logs: all,
      performances: [],
      weeklyWeights: [],
      targetWeight: null,
      campaign: yoga,
    })
    expect(list.filter((b) => !b.earned).map((b) => b.id)).toEqual(['legendary'])
  })

  it('imports a yoga class and a walk as its own sessions', () => {
    const workout = (id: string, activity: 'other' | 'walking', rawActivity: string, date: string) => ({
      kind: 'workout' as const,
      id,
      date,
      activity,
      rawActivity,
      start: `${date}T06:00:00Z`,
      end: `${date}T06:30:00Z`,
      minutes: 30,
      km: null,
      source: 'Watch',
    })
    const plan = buildImportPlan(
      [workout('y', 'other', 'Yoga', '2027-01-04'), workout('w', 'walking', 'Walking', '2027-01-05')],
      {
        today: '2027-01-06',
        logs: [],
        walks: [],
        body: [],
        healthDays: [],
        levelForWeek: () => 1,
        campaign: yoga,
      },
    )
    expect(plan.map((i) => i.target)).toEqual([
      { type: 'session', sessionId: 'w1-yogaFlow' },
      { type: 'session', sessionId: 'w1-walk' },
    ])
  })
})
