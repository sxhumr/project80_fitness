import request from 'supertest'
import { beforeEach, describe, expect, it } from 'vitest'
import { loadConfig } from '../src/config.js'
import { accounts } from '../src/db/schema.js'
import { seedDemo } from '../src/demo/seed.js'
import { OWNER, setup, type TestApp } from './helpers.js'

const NEW = 'a brand new password'
const change = { currentPassword: OWNER.password, newPassword: NEW }

let t: TestApp
beforeEach(async () => {
  t = await setup()
})
const login = (password: string) =>
  request(t.app).post('/api/auth/login').send({ username: OWNER.username, password })

describe('PUT /api/auth/password', () => {
  it('stores only an Argon2id hash, keeps this device and signs out the others', async () => {
    const here = await t.owner()
    const other = await t.owner()
    const res = await here.put('/api/auth/password').send(change).expect(200)
    expect(res.text).not.toContain(NEW)
    const [stored] = await t.db.select().from(accounts)
    expect(stored?.passwordHash).toMatch(/^\$argon2id\$/)
    expect(JSON.stringify(stored)).not.toContain(NEW)

    await here.get('/api/state').expect(200)
    await other.get('/api/state').expect(401)
    await login(OWNER.password).expect(401)
    await login(NEW).expect(200)
  })

  it('refuses a short, unchanged or malformed password', async () => {
    const me = await t.owner()
    const send = (body: object) => me.put('/api/auth/password').send(body)
    await send({ ...change, newPassword: 'short' }).expect(400)
    await send({ ...change, newPassword: OWNER.password }).expect(400)
    await send({ newPassword: NEW }).expect(400)
    await send({ ...change, username: 'someone-else' }).expect(400)
    await login(OWNER.password).expect(200)
  })

  it('needs the current password, and locks after five wrong guesses', async () => {
    const me = await t.owner()
    for (let i = 0; i < 5; i++)
      await me
        .put('/api/auth/password')
        .send({ ...change, currentPassword: 'wrong guess' })
        .expect(403)
    await me.put('/api/auth/password').send(change).expect(429)
    t.clock.now = new Date(t.clock.now.getTime() + 16 * 60_000)
    await me.put('/api/auth/password').send(change).expect(200)
  })

  it('is refused in the demo', async () => {
    await seedDemo(t.db)
    const demo = request.agent(t.app)
    await demo.post('/api/auth/demo').send({}).expect(200)
    await demo.put('/api/auth/password').send(change).expect(403)
  })
})

describe('production database URL', () => {
  const load = (DATABASE_URL: string) => () => loadConfig({ NODE_ENV: 'production', DATABASE_URL })
  it('must be encrypted', () => {
    expect(load('libsql://db.example.com')).not.toThrow()
    for (const url of ['http://db.example.com', 'ws://db.example.com', 'libsql://db.example.com?tls=0'])
      expect(load(url)).toThrow(/encrypted/)
  })
})
