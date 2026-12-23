import { describe, expect, it } from 'vitest'
import type { LoggedSession } from '../sessions.js'
import { buildImportPlan, type ImportContext } from './plan.js'
import type { HealthEntry, WorkoutEntry } from './types.js'

// A fictional player on Tue 12 Jan 2027, day 21, still at level 1.
const ctx = (over: Partial<ImportContext> = {}): ImportContext => ({
  today: '2027-01-12',
  logs: [],
  walks: [],
  body: [],
  healthDays: [],
  levelForWeek: () => 1,
  ...over,
})

const workout = (
  id: string,
  activity: WorkoutEntry['activity'],
  start: string,
  minutes: number,
  extra: Partial<WorkoutEntry> = {},
): WorkoutEntry => ({
  id,
  kind: 'workout',
  activity,
  rawActivity: activity,
  date: start.slice(0, 10),
  start,
  end: new Date(Date.parse(start) + minutes * 60_000).toISOString(),
  minutes,
  km: null,
  source: 'Phone',
  ...extra,
})

const plan = (entries: HealthEntry[], c = ctx()) => buildImportPlan(entries, c)

describe('import plan: workouts', () => {
  it('matches a run to the cardio session of its week', () => {
    const [item] = plan([workout('r1', 'running', '2027-01-11T06:30:00+02:00', 32, { km: 4.2 })])
    expect(item).toMatchObject({
      status: 'new',
      target: { type: 'session', sessionId: 'w3-cardio' },
      label: 'Run, 32 min, 4.2 km',
      selected: true,
    })
  })

  it('matches hikes and rides to adventure day, and strength to the nearest strength session', () => {
    const items = plan([
      workout('h1', 'hiking', '2027-01-09T08:00:00+02:00', 90),
      workout('s1', 'strength', '2027-01-07T18:00:00+02:00', 45),
    ])
    expect(items.find((i) => i.id === 'h1')?.target).toEqual({ type: 'session', sessionId: 'w3-adventure' })
    const strength = items.find((i) => i.id === 's1')
    expect(strength).toMatchObject({
      status: 'choose',
      target: { type: 'session', sessionId: 'w3-strengthB' },
    })
    expect(strength?.note).toMatch(/add your sets after/)
  })

  it('offers a level 1 walk as the bonus walk or the cardio session, bonus walk first', () => {
    const [item] = plan([workout('w1', 'walking', '2027-01-10T07:00:00+02:00', 30)])
    expect(item?.status).toBe('choose')
    expect(item?.target).toEqual({ type: 'walk', date: '2027-01-10' })
    expect(item?.options).toContainEqual({ type: 'session', sessionId: 'w3-cardio' })
  })

  it('keeps a walk to the bonus walk once past level 1, and skips short walks', () => {
    const items = plan(
      [
        workout('w1', 'walking', '2027-01-10T07:00:00+02:00', 30),
        workout('w2', 'walking', '2027-01-11T07:00:00+02:00', 12),
      ],
      ctx({ levelForWeek: () => 3 }),
    )
    expect(items.find((i) => i.id === 'w1')).toMatchObject({ status: 'new', target: { type: 'walk' } })
    expect(items.find((i) => i.id === 'w2')).toMatchObject({
      status: 'skipped',
      note: expect.stringMatching(/Under 20/),
    })
  })

  it('counts a workout recorded by phone and watch once', () => {
    const items = plan([
      workout('phone', 'running', '2027-01-11T06:30:00+02:00', 30, { source: 'Phone' }),
      workout('watch', 'running', '2027-01-11T06:31:00+02:00', 31, { source: 'Watch', km: 4 }),
    ])
    expect(items.filter((i) => i.status === 'new')).toHaveLength(1)
    expect(items.find((i) => i.id === 'watch')?.status).toBe('new')
    expect(items.find((i) => i.id === 'phone')).toMatchObject({
      status: 'skipped',
      note: expect.stringMatching(/Watch/),
    })
  })

  it('fills each session once: a second run that week is skipped', () => {
    const items = plan([
      workout('r1', 'running', '2027-01-07T06:30:00+02:00', 30),
      workout('r2', 'running', '2027-01-11T06:30:00+02:00', 30),
    ])
    expect(items.find((i) => i.id === 'r1')?.status).toBe('new')
    expect(items.find((i) => i.id === 'r2')?.status).toBe('skipped')
  })

  it('never replaces a manual log without asking, and recognises its own earlier import', () => {
    const manual: LoggedSession = {
      id: 'w3-cardio',
      status: 'done',
      date: '2027-01-11',
      source: 'manual',
      verified: false,
    }
    const [conflict] = plan(
      [workout('r1', 'running', '2027-01-11T06:30:00+02:00', 30)],
      ctx({ logs: [manual] }),
    )
    expect(conflict).toMatchObject({ status: 'conflict', selected: false })

    const imported: LoggedSession = { ...manual, source: 'health', details: { healthId: 'r1' } }
    const [again] = plan(
      [workout('r1', 'running', '2027-01-11T06:30:00+02:00', 30)],
      ctx({ logs: [imported] }),
    )
    expect(again?.status).toBe('already')
  })

  it('skips other activities, the future and dates outside the campaign', () => {
    const items = plan([
      workout('y1', 'other', '2027-01-08T06:30:00+02:00', 40, { rawActivity: 'Yoga' }),
      workout('f1', 'running', '2027-01-13T06:30:00+02:00', 30),
      workout('o1', 'running', '2026-12-20T06:30:00+02:00', 30),
    ])
    expect(items.map((i) => [i.id, i.status, i.note])).toEqual([
      ['o1', 'skipped', 'Outside the campaign'],
      ['y1', 'skipped', 'Yoga is not a Project 80 session type'],
      ['f1', 'skipped', 'In the future'],
    ])
  })
})

describe('import plan: measurements', () => {
  const weight = (id: string, date: string, time: string, kg: number): HealthEntry => ({
    id,
    kind: 'weight',
    date,
    time,
    kg,
    source: 'Scale',
  })

  it('takes the first reading of the day and skips later ones', () => {
    const items = plan([weight('b', '2027-01-10', '19:00', 80.4), weight('a', '2027-01-10', '07:10', 79.9)])
    expect(items.find((i) => i.id === 'a')).toMatchObject({
      status: 'new',
      target: { type: 'weight', date: '2027-01-10' },
    })
    expect(items.find((i) => i.id === 'b')?.status).toBe('skipped')
  })

  it('asks before replacing a manual weight, updates an earlier import, and skips an identical one', () => {
    const entry = weight('a', '2027-01-10', '07:10', 79.9)
    expect(
      plan(
        [entry],
        ctx({ body: [{ type: 'weight', date: '2027-01-10', value: 80.5, source: 'manual' }] }),
      )[0],
    ).toMatchObject({ status: 'conflict', selected: false })
    expect(
      plan(
        [entry],
        ctx({ body: [{ type: 'weight', date: '2027-01-10', value: 80.5, source: 'health' }] }),
      )[0],
    ).toMatchObject({ status: 'new', note: 'Updates the earlier import' })
    expect(
      plan([entry], ctx({ body: [{ type: 'weight', date: '2027-01-10', value: 79.9, source: 'manual' }] }))[0]
        ?.status,
    ).toBe('already')
  })

  it('imports daily steps and sleep for display, once', () => {
    const steps: HealthEntry = { id: 's', kind: 'steps', date: '2027-01-10', steps: 9120 }
    expect(plan([steps])[0]).toMatchObject({ status: 'new', label: '9,120 steps' })
    expect(
      plan([steps], ctx({ healthDays: [{ date: '2027-01-10', steps: 9120, sleepMinutes: null }] }))[0]
        ?.status,
    ).toBe('already')
  })
})
