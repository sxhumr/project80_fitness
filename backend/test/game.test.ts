import type request from 'supertest'
import { beforeAll, describe, expect, it } from 'vitest'
import { SCHEDULE } from '@project80/shared'
import { setup, type TestApp } from './helpers.js'

type Agent = ReturnType<typeof request.agent>

let t: TestApp
let me: Agent
beforeAll(async () => {
  t = await setup('2027-01-12T18:00:00Z') // Tue 12 Jan, day 21, evening
  me = await t.owner()
})

const baseline = { date: '2026-12-23', weight: 90, waist: 100, plank: 30, pushUps: 10 }

describe('baseline and past sessions', () => {
  it('saves the baseline without paying XP', async () => {
    const res = await me.put('/api/baseline').send(baseline).expect(200)
    expect(res.body.after).toBe(0)
    const state = await me.get('/api/state').expect(200)
    expect(state.body).toMatchObject({ baselineSaved: true, dayNumber: 21, week: 3 })
    // Tue 12 Jan is a cardio day at level 1 (no check-ins yet); Thursday's strength B is next.
    expect(state.body.reminder).toMatchObject({
      date: '2027-01-12',
      session: { id: 'w3-cardio', title: 'Cardio' },
      items: [
        { label: 'Warm-up walk' },
        { label: 'Brisk walk', detail: '20 min' },
        { label: 'Cool-down walk' },
      ],
      next: { id: 'w4-strengthB', date: '2027-01-14', summary: 'Six exercises, 2 sets each' },
    })
    expect(state.body.reminder.stillOpen.map((s: { id: string }) => s.id)).toEqual([
      'w3-strengthB',
      'w3-home',
      'w3-adventure',
      'w3-strengthA',
    ])
  })

  it('logs a session on a past date, pays once, and undoes it', async () => {
    const log = {
      status: 'done',
      date: '2026-12-24',
      sets: [{ exercise: 'Goblet squats', kg: 12, reps: 10 }],
    }
    const first = await me.put('/api/sessions/w1-strengthB/log').send(log).expect(200)
    expect(first.body).toMatchObject({ before: 0, after: 25, gained: [{ id: 'w1-strengthB', xp: 25 }] })

    const again = await me.put('/api/sessions/w1-strengthB/log').send(log).expect(200)
    expect(again.body).toMatchObject({ before: 25, after: 25, gained: [] })

    const undo = await me.delete('/api/sessions/w1-strengthB/log').expect(200)
    expect(undo.body).toMatchObject({ after: 0, lost: [{ id: 'w1-strengthB' }] })
    await me.delete('/api/sessions/w1-strengthB/log').expect(404)
  })

  it('rejects dates outside the session week or in the future', async () => {
    const bad = async (id: string, date: string) =>
      (await me.put(`/api/sessions/${id}/log`).send({ status: 'done', date }).expect(400)).body.error
        .message as string
    expect(await bad('w1-cardio', '2026-12-30')).toMatch(/2026-12-23 to 2026-12-29/)
    expect(await bad('w3-cardio', '2027-01-13')).toMatch(/up to today/)
    await me.put('/api/sessions/w5-cardio/log').send({ status: 'done', date: '2027-01-20' }).expect(409)
  })

  it('rejects malformed input with field-level issues', async () => {
    const res = await me
      .put('/api/sessions/w1-cardio/log')
      .send({ status: 'done', date: '2026-02-30', minutes: -5, hacked: true })
      .expect(400)
    expect(res.body.error.code).toBe('invalid_input')
    expect(res.body.error.issues.map((i: { path: string }) => i.path).sort()).toEqual(['', 'date', 'minutes'])
    await me.put('/api/sessions/w9-cardio/log').send({ status: 'done', date: '2026-12-24' }).expect(400)
    await me.get('/api/sessions/w1-nothing').expect(404)
    await me
      .put('/api/sessions/w1-cardio/log')
      .send({ status: 'done', date: '2026-12-24', sets: [{ exercise: 'Leg press', kg: 1, reps: 1 }] })
      .expect(400)
    await me
      .put('/api/sessions/w1-strengthA/log')
      .send({ status: 'done', date: '2026-12-28', sets: [{ exercise: 'Leg press', kg: 1, reps: 1 }] })
      .expect(400)
    await me
      .put('/api/sessions/w1-cardio/log')
      .set('Content-Type', 'application/json')
      .send('{oops')
      .expect(400)
  })

  it('validates body entries and walks', async () => {
    await me.put('/api/body/weight/2027-01-10').send({ value: 89.2 }).expect(200)
    await me.put('/api/body/weight/2027-01-10').send({ value: 900 }).expect(400)
    await me.put('/api/body/height/2027-01-10').send({ value: 180 }).expect(400)
    await me.put('/api/body/weight/2027-01-13').send({ value: 89 }).expect(400)
    await me.delete('/api/body/weight/2026-12-23').expect(409) // part of the baseline
    const walk = await me.put('/api/walks/2027-01-10').send({ minutes: 25 }).expect(200)
    expect(walk.body.gained).toMatchObject([{ id: 'walk-2027-01-10', xp: 10 }])
    const short = await me.put('/api/walks/2027-01-11').send({ minutes: 15 }).expect(200)
    expect(short.body.gained).toEqual([])
    await me.delete('/api/walks/2027-01-10').expect(200)
    await me.delete('/api/walks/2027-01-11').expect(200)
  })
})

describe('bosses', () => {
  it('pays a plank boss and a plank record in the same week once', async () => {
    const detail = await me.get('/api/bosses/3').expect(200)
    expect(detail.body).toMatchObject({ safety: 'Stop if anything hurts.', record: 30, won: false })
    const res = await me
      .post('/api/bosses/3')
      .send({ date: '2027-01-11', attempt: { type: 'plank', seconds: 45 } })
      .expect(200)
    expect(res.body.won).toBe(true)
    expect(res.body.xp.after - res.body.xp.before).toBe(15)
    await me
      .post('/api/bosses/3')
      .send({ date: '2027-01-11', attempt: { type: 'plank', seconds: 50 } })
      .expect(409)
    const undo = await me.delete('/api/bosses/3').expect(200)
    expect(undo.body.after).toBe(undo.body.before - 15)
  })
  it('refuses the wrong attempt type and a boss from a later week', async () => {
    await me
      .post('/api/bosses/3')
      .send({ date: '2027-01-11', attempt: { type: 'walk', minutes: 60 } })
      .expect(200)
    await me
      .post('/api/bosses/5')
      .send({ date: '2027-01-12', attempt: { type: 'jog', minutes: 9 } })
      .expect(409)
    await me
      .post('/api/bosses/7')
      .send({ date: '2027-01-12', attempt: { type: 'jog', minutes: 9 } })
      .expect(400)
  })
})

describe('weekly check-in', () => {
  it('asks about every unfinished session and decides the level', async () => {
    await me.put('/api/sessions/w2-strengthB/log').send({ status: 'done', date: '2026-12-31' }).expect(200)
    await me.put('/api/sessions/w2-home/log').send({ status: 'done', date: '2027-01-01' }).expect(200)
    await me.put('/api/sessions/w2-adventure/log').send({ status: 'done', date: '2027-01-02' }).expect(200)

    const preview = await me.get('/api/check-ins/2').expect(200)
    expect(preview.body.unfinished.map((s: { id: string }) => s.id)).toEqual(['w2-strengthA', 'w2-cardio'])

    await me
      .post('/api/check-ins/2')
      .send({ feel: 'right', reasons: { 'w2-strengthA': 'bored' } })
      .expect(400)

    const res = await me
      .post('/api/check-ins/2')
      .send({ feel: 'right', reasons: { 'w2-strengthA': 'bored', 'w2-cardio': 'ill' } })
      .expect(200)
    expect(res.body).toMatchObject({ result: 'pause', pot: 100 })
    await me.post('/api/check-ins/2').send({ feel: 'right', reasons: {} }).expect(409)

    const state = await me.get('/api/state').expect(200)
    expect(state.body.pausedNote).toMatch(/Resume when you feel well/)
    await me.delete('/api/sessions/w2-cardio/log').expect(409) // a miss belongs to the check-in

    await me.delete('/api/check-ins/2').expect(200)
    const after = await me.get('/api/check-ins/2').expect(200)
    expect(after.body.submitted).toBeNull()
    expect(after.body.unfinished).toHaveLength(2)
  })
  it('stays closed until the evening of the last day', async () => {
    t.clock.now = new Date('2027-01-12T16:00:00Z')
    await me.post('/api/check-ins/3').send({ feel: 'right', reasons: {} }).expect(409)
    t.clock.now = new Date('2027-01-12T18:00:00Z')
  })
})

describe('backup and restore', () => {
  it('round-trips every record and rejects a foreign file', async () => {
    const backup = (await me.get('/api/backup').expect(200)).body
    expect(backup).toMatchObject({ app: 'project80', version: 1 })
    const before = (await me.get('/api/state').expect(200)).body

    await me.delete('/api/sessions/w2-home/log').expect(200)
    const restored = await me.post('/api/restore').send(backup).expect(200)
    expect(restored.body.restored.logs).toBe(backup.data.logs.length)
    const after = (await me.get('/api/state').expect(200)).body
    expect(after.xp).toBe(before.xp)
    expect(after.doneSessions).toBe(before.doneSessions)

    await me
      .post('/api/restore')
      .send({ ...backup, app: 'other' })
      .expect(400)
    const bad = structuredClone(backup)
    bad.data.logs.push({ ...bad.data.logs[0], id: 'w9-cardio' })
    await me.post('/api/restore').send(bad).expect(400)
    expect((await me.get('/api/state').expect(200)).body.xp).toBe(before.xp) // nothing half-applied
  })
})

describe('a whole season', () => {
  it('gives 965 XP for every session done, and still 965 when logged twice', async () => {
    const t2 = await setup('2027-02-01T12:00:00Z')
    const agent = await t2.owner()
    for (const round of [1, 2]) {
      for (const s of SCHEDULE) {
        await agent.put(`/api/sessions/${s.id}/log`).send({ status: 'done', date: s.date }).expect(200)
      }
      const state = await agent.get('/api/state').expect(200)
      expect([round, state.body.xp, state.body.doneSessions, state.body.rank.name]).toEqual([
        round,
        965,
        29,
        'Elite',
      ])
    }
  })
})
