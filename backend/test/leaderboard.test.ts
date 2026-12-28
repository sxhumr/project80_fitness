import request from 'supertest'
import { beforeEach, describe, expect, it } from 'vitest'
import { eq } from 'drizzle-orm'
import { POLICY_VERSION, type LeaderboardRow } from '@project80/shared'
import { accounts } from '../src/db/schema.js'
import { DEMO_DISPLAY_NAME } from '../src/demo/leaderboard.js'
import { seedDemo } from '../src/demo/seed.js'
import { leaderboardSchema } from '../src/http/schemas.js'
import { authRepository } from '../src/repositories/auth.js'
import { seedUsers } from '../src/services/seedUsers.js'
import { setup, type TestApp } from './helpers.js'

type Agent = ReturnType<typeof request.agent>

const PASSWORD = 'fictional password'
const player = (username: string, displayName?: string) => ({
  username,
  password: PASSWORD,
  timeZone: 'UTC',
  displayName,
})

let t: TestApp
let ann: Agent
let ben: Agent

async function signIn(username: string): Promise<Agent> {
  const agent = request.agent(t.app)
  await agent.post('/api/auth/login').send({ username, password: PASSWORD }).expect(200)
  return agent
}
const accept = (agent: Agent) =>
  agent.post('/api/auth/consent').send({ decision: 'accept', version: POLICY_VERSION }).expect(200)
const join = async (agent: Agent, displayName: string) => {
  await accept(agent)
  await agent.put('/api/profile').send({ displayName, showOnLeaderboard: true }).expect(200)
}
const board = async (agent: Agent) =>
  (await agent.get('/api/leaderboard').expect(200)).body as LeaderboardRow[]
const logCardio = (agent: Agent) =>
  agent.put('/api/sessions/w1-cardio/log').send({ status: 'done', date: '2026-12-29' }).expect(200)

beforeEach(async () => {
  t = await setup()
  await seedUsers(authRepository(t.db), [player('user-ann', 'Ann'), player('user-ben')])
  ann = await signIn('user-ann')
  ben = await signIn('user-ben')
})

describe('GET /api/leaderboard', () => {
  it('sends exactly name, status and xp, and is never cached', async () => {
    await join(ann, 'Ann')
    await join(ben, 'Ben')
    await ann
      .put('/api/baseline')
      .send({ date: '2026-12-23', weight: 91.3, waist: 99, plank: 30, pushUps: 10 })
    const res = await ben.get('/api/leaderboard').expect(200)
    expect(res.headers['cache-control']).toBe('private, no-store')
    expect(res.body).toHaveLength(2)
    for (const row of res.body as object[]) expect(Object.keys(row).sort()).toEqual(['name', 'status', 'xp'])
    expect(res.text).not.toMatch(/user-ann|user-ben|91\.3/)
  })

  it('has a response schema that refuses an extra field', () => {
    const row = { name: 'Ann', status: 'Rookie', xp: 0 }
    expect(leaderboardSchema.safeParse([row]).success).toBe(true)
    expect(leaderboardSchema.safeParse([{ ...row, id: 1 }]).success).toBe(false)
  })

  it('needs a session', async () => {
    await request(t.app).get('/api/leaderboard').expect(401)
    await request(t.app).get('/api/leaderboard?limit=5').expect(401)
  })

  it('refuses query parameters and a body', async () => {
    await ann.get('/api/leaderboard?xp=9999').expect(400)
    await ann.get('/api/leaderboard').send({ xp: 9999 }).expect(400)
  })

  it('sorts by XP, keeps ties equal, and follows a save and an undo', async () => {
    await join(ann, 'Ann')
    await join(ben, 'Ben')
    await logCardio(ben)
    expect(await board(ann)).toEqual([
      { name: 'Ben', status: 'Rookie', xp: 20 },
      { name: 'Ann', status: 'Rookie', xp: 0 },
    ])
    await logCardio(ann)
    expect((await board(ben)).map((r) => [r.name, r.xp])).toEqual([
      ['Ann', 20],
      ['Ben', 20],
    ])
    await ben.delete('/api/sessions/w1-cardio/log').expect(200)
    expect((await board(ann)).map((r) => [r.name, r.xp])).toEqual([
      ['Ann', 20],
      ['Ben', 0],
    ])
  })

  it('agrees with the XP and rank on Today', async () => {
    await join(ann, 'Ann')
    await ann.put('/api/baseline').send({ date: '2026-12-23', weight: 90, waist: 99, plank: 30, pushUps: 10 })
    for (const [id, date] of [
      ['w1-strengthB', '2026-12-24'],
      ['w1-home', '2026-12-25'],
      ['w1-adventure', '2026-12-26'],
      ['w1-strengthA', '2026-12-28'],
      ['w1-cardio', '2026-12-29'],
    ] as const)
      await ann
        .put(`/api/sessions/${id}/log`)
        .send({
          status: 'done',
          date,
          ...(id === 'w1-strengthB' ? { sets: [{ exercise: 'Planks', kg: 0, reps: 60 }] } : {}),
        })
        .expect(200)
    await ann.put('/api/walks/2026-12-27').send({ minutes: 30 }).expect(200)
    await ann
      .post('/api/bosses/1')
      .send({ date: '2026-12-27', attempt: { type: 'walk', minutes: 60 } })
      .expect(200)
    const state = (await ann.get('/api/state').expect(200)).body
    expect(state.xp).toBeGreaterThan(165)
    expect(await board(ann)).toEqual([{ name: 'Ann', status: state.rank.name, xp: state.xp }])
  })
})

describe('choosing to appear', () => {
  it('is off by default, even with a seeded name, and can be turned off again', async () => {
    expect(await board(ann)).toEqual([])
    expect((await ann.get('/api/auth/me')).body).toMatchObject({
      displayName: 'Ann',
      showOnLeaderboard: false,
    })
    await join(ann, 'Ann')
    expect(await board(ben)).toHaveLength(1)
    await ann.put('/api/profile').send({ displayName: 'Ann', showOnLeaderboard: false }).expect(200)
    expect(await board(ben)).toEqual([])
  })

  it('needs an accepted policy and a name, and declining the policy hides you', async () => {
    const show = { displayName: 'Ann', showOnLeaderboard: true }
    await ann.put('/api/profile').send(show).expect(403)
    await accept(ann)
    await ann.put('/api/profile').send({ displayName: null, showOnLeaderboard: true }).expect(400)
    await ann.put('/api/profile').send(show).expect(200)
    await ann.post('/api/auth/consent').send({ decision: 'decline', version: POLICY_VERSION }).expect(200)
    expect(await board(ben)).toEqual([])
  })

  it('refuses usernames, emails, unknown fields and names already taken', async () => {
    const save = (displayName: string, extra = {}) =>
      ben.put('/api/profile').send({ displayName, showOnLeaderboard: false, ...extra })
    await save('User-Ben').expect(400)
    await save('ben@example.com').expect(400)
    await save('x'.repeat(31)).expect(400)
    await save('Ben', { xp: 5000 }).expect(400)
    await save('  ANN ').expect(409)
    await save('Ben').expect(200)
    await save('Ben').expect(200)
  })
})

describe('demo', () => {
  it('shows fictional players only, and real players never see the demo', async () => {
    await seedDemo(t.db)
    await join(ann, 'Ann')
    const demo = request.agent(t.app)
    const me = await demo.post('/api/auth/demo').send({}).expect(200)
    expect(me.body.displayName).toBe(DEMO_DISPLAY_NAME)
    const rows = await board(demo)
    expect(rows.map((r) => r.name)).toContain(DEMO_DISPLAY_NAME)
    expect(rows.map((r) => r.name)).not.toContain('Ann')
    for (const row of rows) expect(Object.keys(row).sort()).toEqual(['name', 'status', 'xp'])
    const own = rows.find((r) => r.name === DEMO_DISPLAY_NAME)
    expect(own?.xp).toBe((await demo.get('/api/state')).body.xp)
    await demo.put('/api/profile').send({ displayName: 'Hi there', showOnLeaderboard: true }).expect(403)

    // Even if the demo account were ever switched on, real players would not see it.
    await t.db
      .update(accounts)
      .set({ displayName: 'Demo', showOnLeaderboard: true })
      .where(eq(accounts.role, 'demo'))
    expect((await board(ann)).map((r) => r.name)).toEqual(['Ann'])
  })
})

describe('seeded players', () => {
  it('keeps every player to their own data', async () => {
    await logCardio(ann)
    expect((await ann.get('/api/state')).body.xp).toBe(20)
    expect((await ben.get('/api/state')).body.xp).toBe(0)
    expect((await ben.get('/api/backup')).body.data.logs).toEqual([])
    await ben.delete('/api/sessions/w1-cardio/log').expect(404)
    expect((await ann.get('/api/state')).body.xp).toBe(20)
  })

  it('can be seeded again without touching existing players', async () => {
    const repo = authRepository(t.db)
    const again = [{ ...player('USER-ANN', 'Other'), password: 'a different password' }, player('user-cat')]
    expect(await seedUsers(repo, again)).toEqual({ created: ['user-cat'], skipped: ['USER-ANN'] })
    await signIn('user-ann')
    expect((await ann.get('/api/auth/me')).body.displayName).toBe('Ann')
  })

  it('writes nothing when any entry is wrong', async () => {
    const repo = authRepository(t.db)
    const bad: unknown[] = [
      [player('user-dan'), { ...player('user-eve'), password: 'short' }],
      [player('user-dan'), player('User-Dan')],
      [player('user-dan', 'Same'), player('user-eve', 'same')],
      [player('user-dan', 'ann')],
      [player('user-dan', 'user-dan')],
      [player('demo')],
      [{ ...player('user-dan'), role: 'owner' }],
    ]
    for (const input of bad) await expect(seedUsers(repo, input)).rejects.toThrow()
    expect(await repo.listNames()).toHaveLength(3)
  })
})
