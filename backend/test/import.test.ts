import { beforeAll, describe, expect, it } from 'vitest'
import type request from 'supertest'
import { stableId, type HealthEntry } from '@project80/shared'
import { setup, type TestApp } from './helpers.js'

type Agent = ReturnType<typeof request.agent>

// Fictional entries, as an adapter would produce them from a small sample export.
const run: HealthEntry = {
  kind: 'workout',
  id: stableId('run', '2027-01-11T06:30'),
  date: '2027-01-11',
  activity: 'running',
  rawActivity: 'HKWorkoutActivityTypeRunning',
  start: '2027-01-11T06:30:00+02:00',
  end: '2027-01-11T07:02:00+02:00',
  minutes: 32,
  km: 4.2,
  source: 'Sample Watch',
}
const weight: HealthEntry = {
  kind: 'weight',
  id: stableId('weight', '2027-01-10T07:10'),
  date: '2027-01-10',
  time: '07:10',
  kg: 79.9,
  source: 'Sample Scale',
}
const steps: HealthEntry = {
  kind: 'steps',
  id: stableId('steps', '2027-01-10'),
  date: '2027-01-10',
  steps: 9120,
}
const entries = [run, weight, steps]

let t: TestApp
let me: Agent
beforeAll(async () => {
  t = await setup('2027-01-12T18:00:00Z')
  me = await t.owner()
})

const apply = (decisions: object[], list = entries) =>
  me.post('/api/import/apply').send({ provider: 'apple', entries: list, decisions })

describe('health import', () => {
  it('previews without writing anything', async () => {
    const res = await me.post('/api/import/preview').send({ provider: 'apple', entries }).expect(200)
    expect(res.body.items.map((i: { label: string; status: string }) => [i.label, i.status])).toEqual([
      ['9,120 steps', 'new'],
      ['Weight 79.9 kg', 'new'],
      ['Run, 32 min, 4.2 km', 'new'],
    ])
    expect((await me.get('/api/state').expect(200)).body.xp).toBe(0)
  })

  it('applies the ticked items and pays for the matched session', async () => {
    const res = await apply(entries.map((e) => ({ id: e.id }))).expect(200)
    expect(res.body).toMatchObject({ applied: 3, refused: [], xp: { gained: [{ id: 'w3-cardio', xp: 20 }] } })
    const session = (await me.get('/api/sessions/w3-cardio').expect(200)).body.session
    expect(session.log).toMatchObject({
      status: 'done',
      date: '2027-01-11',
      minutes: 32,
      km: 4.2,
      source: 'health',
    })
    const progress = (await me.get('/api/progress').expect(200)).body
    expect(progress.weights).toContainEqual(
      expect.objectContaining({ date: '2027-01-10', value: 79.9, source: 'health' }),
    )
    expect(progress.healthDays).toEqual([{ date: '2027-01-10', steps: 9120, sleepMinutes: null }])
  })

  it('changes nothing when the same file is imported again', async () => {
    const before = (await me.get('/api/backup').expect(200)).body.data
    const preview = await me.post('/api/import/preview').send({ provider: 'apple', entries }).expect(200)
    expect(preview.body.items.every((i: { status: string }) => i.status === 'already')).toBe(true)
    const res = await apply(entries.map((e) => ({ id: e.id }))).expect(200)
    expect(res.body.applied).toBe(0)
    expect(res.body.xp.gained).toEqual([])
    expect((await me.get('/api/backup').expect(200)).body.data).toEqual(before)
  })

  it('never replaces a manual entry without an explicit yes', async () => {
    await me.put('/api/body/weight/2027-01-11').send({ value: 81 }).expect(200)
    const manualClash: HealthEntry = {
      ...weight,
      id: stableId('weight', '2027-01-11T07:00'),
      date: '2027-01-11',
      time: '07:00',
      kg: 80.2,
    }
    const preview = await me
      .post('/api/import/preview')
      .send({ provider: 'apple', entries: [manualClash] })
      .expect(200)
    expect(preview.body.items[0]).toMatchObject({ status: 'conflict', selected: false })

    const refused = await apply([{ id: manualClash.id }], [manualClash]).expect(200)
    expect(refused.body).toMatchObject({ applied: 0, refused: [{ id: manualClash.id }] })
    expect((await me.get('/api/progress').expect(200)).body.weights).toContainEqual(
      expect.objectContaining({ date: '2027-01-11', value: 81 }),
    )

    await apply([{ id: manualClash.id, overwrite: true }], [manualClash]).expect(200)
    expect((await me.get('/api/progress').expect(200)).body.weights).toContainEqual(
      expect.objectContaining({ date: '2027-01-11', value: 80.2, source: 'health' }),
    )
  })

  it('refuses a choice that was not offered', async () => {
    const res = await apply([{ id: run.id, target: { type: 'session', sessionId: 'w3-home' } }]).expect(200)
    expect(res.body.applied).toBe(0)
  })

  it('validates every entry again on the server', async () => {
    const bad = (entry: object) =>
      me
        .post('/api/import/preview')
        .send({ provider: 'apple', entries: [entry] })
        .expect(400)
    await bad({ ...weight, kg: 5 })
    await bad({ ...run, start: '2027-01-11 06:30:00 +0200' })
    await bad({ ...run, id: 'not-an-id' })
    await bad({ ...steps, extra: true })
    await me.post('/api/import/preview').send({ provider: 'fitbit', entries: [] }).expect(400)
    await me
      .post('/api/import/preview')
      .send({ provider: 'apple', entries: Array(3001).fill(steps) })
      .expect(400)
  })
})
