import request from 'supertest'
import { beforeAll, describe, expect, it } from 'vitest'
import { seedDemo } from '../src/demo/seed.js'
import { OWNER, setup, type TestApp } from './helpers.js'

/** Every data endpoint, so a new route cannot slip in without auth. */
const DATA_ENDPOINTS: [string, string][] = [
  ['get', '/api/state'],
  ['get', '/api/sessions/w1-cardio'],
  ['put', '/api/sessions/w1-cardio/log'],
  ['delete', '/api/sessions/w1-cardio/log'],
  ['put', '/api/baseline'],
  ['put', '/api/body/weight/2027-01-01'],
  ['delete', '/api/body/weight/2027-01-01'],
  ['put', '/api/walks/2027-01-01'],
  ['delete', '/api/walks/2027-01-01'],
  ['get', '/api/bosses/1'],
  ['post', '/api/bosses/1'],
  ['delete', '/api/bosses/1'],
  ['get', '/api/check-ins/1'],
  ['post', '/api/check-ins/1'],
  ['delete', '/api/check-ins/1'],
  ['get', '/api/progress'],
  ['get', '/api/badges'],
  ['get', '/api/settings'],
  ['put', '/api/settings'],
  ['get', '/api/backup'],
  ['post', '/api/restore'],
  ['get', '/api/auth/me'],
  ['post', '/api/auth/logout'],
]

type Method = 'get' | 'put' | 'post' | 'delete'
/** Calls any method on a supertest client or agent, which share the same request methods. */
const call = (client: unknown, method: string, path: string) =>
  (client as Record<Method, (p: string) => request.Test>)[method as Method](path).send({})

let t: TestApp
beforeAll(async () => {
  t = await setup()
  await seedDemo(t.db)
})

describe('signed out', () => {
  it('answers the health check', async () => {
    await request(t.app).get('/api/health').expect(200, { ok: true })
  })
  it.each(DATA_ENDPOINTS)('rejects %s %s', async (method, path) => {
    const res = await call(request(t.app), method, path)
    expect(res.status).toBe(401)
    expect(res.body.error.code).toBe('unauthenticated')
  })
  it('rejects a made-up session cookie', async () => {
    await request(t.app).get('/api/state').set('Cookie', 'p80_session=not-a-real-token').expect(401)
  })
})

describe('login', () => {
  it('sets an HttpOnly, SameSite=Strict cookie with an expiry', async () => {
    const res = await request(t.app).post('/api/auth/login').send(OWNER).expect(200)
    expect(res.body).toEqual({ username: OWNER.username, role: 'owner', readOnly: false })
    const cookie = String(res.headers['set-cookie'])
    expect(cookie).toMatch(/HttpOnly/)
    expect(cookie).toMatch(/SameSite=Strict/)
    expect(cookie).toMatch(/Expires=/)
  })
  it('refuses a wrong password and validates the body', async () => {
    await request(t.app)
      .post('/api/auth/login')
      .send({ ...OWNER, password: 'wrong' })
      .expect(401)
    const res = await request(t.app).post('/api/auth/login').send({ username: '' }).expect(400)
    expect(res.body.error.code).toBe('invalid_input')
  })
  it('requires JSON for anything that changes data', async () => {
    await request(t.app).post('/api/auth/login').type('form').send('username=a&password=b').expect(415)
  })
  it('cannot sign in to the demo account with a password', async () => {
    await request(t.app)
      .post('/api/auth/login')
      .send({ username: 'demo', password: 'anything at all' })
      .expect(401)
  })
  it('signs out and the old cookie stops working', async () => {
    const agent = await t.owner()
    await agent.get('/api/auth/me').expect(200)
    await agent.post('/api/auth/logout').send({}).expect(204)
    await agent.get('/api/auth/me').expect(401)
  })
  it('expires sessions after their lifetime', async () => {
    const agent = await t.owner()
    const saved = t.clock.now
    t.clock.now = new Date(saved.getTime() + 31 * 24 * 3600_000)
    await agent.get('/api/state').expect(401)
    t.clock.now = saved
  })
})

describe('rate limit', () => {
  it('locks a username after five wrong passwords, stored in the database', async () => {
    const t2 = await setup()
    const wrong = { username: OWNER.username, password: 'nope nope nope' }
    for (let i = 0; i < 5; i++) await request(t2.app).post('/api/auth/login').send(wrong).expect(401)
    const res = await request(t2.app).post('/api/auth/login').send(OWNER).expect(429)
    expect(Number(res.headers['retry-after'])).toBeGreaterThan(0)
    // The lock lifts when the 15-minute window has passed.
    t2.clock.now = new Date(t2.clock.now.getTime() + 16 * 60_000)
    await request(t2.app).post('/api/auth/login').send(OWNER).expect(200)
  })
})

describe('demo', () => {
  it('is read-only on the server', async () => {
    const demo = request.agent(t.app)
    const me = await demo.post('/api/auth/demo').send({}).expect(200)
    expect(me.body).toMatchObject({ role: 'demo', readOnly: true })
    const state = await demo.get('/api/state').expect(200)
    expect(state.body.today).toBe('2027-01-12')
    expect(state.body.doneSessions).toBeGreaterThan(0)

    const writes = DATA_ENDPOINTS.filter(([m, p]) => m !== 'get' && !p.startsWith('/api/auth'))
    for (const [method, path] of writes) {
      const res = await call(demo, method, path)
      expect([method, path, res.status]).toEqual([method, path, 403])
    }
  })
  it('keeps its data apart from the owner', async () => {
    const owner = await t.owner()
    const state = await owner.get('/api/state').expect(200)
    expect(state.body.doneSessions).toBe(0)
    expect(state.body.xp).toBe(0)
  })
})
