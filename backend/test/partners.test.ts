import request from 'supertest'
import { beforeEach, describe, expect, it } from 'vitest'
import {
  POLICY_VERSION,
  type CheckInPreview,
  type MissReason,
  type NotificationsData,
  type PartnersData,
  type ReviewItem,
} from '@project80/shared'
import { seedDemo } from '../src/demo/seed.js'
import { authRepository } from '../src/repositories/auth.js'
import { seedUsers } from '../src/services/seedUsers.js'
import { setup, type TestApp } from './helpers.js'

type Agent = ReturnType<typeof request.agent>
const PASSWORD = 'fictional password'
const DAY = 86_400_000

let t: TestApp
let ann: Agent
let ben: Agent
let cat: Agent

async function player(name: string): Promise<Agent> {
  await seedUsers(authRepository(t.db), [
    { username: `user-${name.toLowerCase()}`, password: PASSWORD, timeZone: 'UTC', displayName: name },
  ])
  const agent = request.agent(t.app)
  await agent
    .post('/api/auth/login')
    .send({ username: `user-${name.toLowerCase()}`, password: PASSWORD })
    .expect(200)
  await agent.post('/api/auth/consent').send({ decision: 'accept', version: POLICY_VERSION }).expect(200)
  await agent.put('/api/profile').send({ displayName: name, showOnLeaderboard: true }).expect(200)
  return agent
}

beforeEach(async () => {
  t = await setup('2027-01-12T18:00:00Z')
  ann = await player('Ann')
  ben = await player('Ben')
  cat = await player('Cat')
})
const later = (days: number) => {
  t.clock.now = new Date(t.clock.now.getTime() + days * DAY)
}

const act = (who: Agent, path: string) => who.post(`/api${path}`).send({})
const invite = (from: Agent, name: string) => from.post('/api/partners/invitations').send({ name })
const partners = async (who: Agent) => (await who.get('/api/partners').expect(200)).body as PartnersData
const reviews = async (who: Agent) => (await who.get('/api/reviews').expect(200)).body as ReviewItem[]
const news = async (who: Agent) => (await who.get('/api/notifications').expect(200)).body as NotificationsData
const types = async (who: Agent) => (await news(who)).items.map((n) => n.type)
const decide = (who: Agent, id: string, decision: string, round = 1) =>
  who.post(`/api/reviews/${id}/decision`).send({ decision, round })
const checkIn = async (who: Agent) => (await who.get('/api/check-ins/1').expect(200)).body as CheckInPreview
const pot = async (who: Agent) => (await who.get('/api/progress').expect(200)).body.pot as number
/** XP on Today, which must always match the leaderboard. */
async function xp(who: Agent, name: string): Promise<number> {
  const own = (await who.get('/api/state').expect(200)).body.xp as number
  const rows = (await who.get('/api/leaderboard').expect(200)).body as { name: string; xp: number }[]
  expect(rows.find((r) => r.name === name)?.xp).toBe(own)
  return own
}

async function pair(from = ann, to = ben, name = 'Ben'): Promise<string> {
  await invite(from, name).expect(204)
  const id = (await partners(to)).invitations[0]?.id ?? ''
  await act(to, `/partners/invitations/${id}/accept`).expect(204)
  return id
}

const FOUR = [
  ['w1-strengthB', '2026-12-24'],
  ['w1-home', '2026-12-25'],
  ['w1-adventure', '2026-12-26'],
  ['w1-strengthA', '2026-12-28'],
] as const
const FOUR_XP = 25 + 20 + 25 + 25

/** Does four of week 1's five sessions, then checks in with a reason for the missed run. */
async function missTheRun(who: Agent, reason: MissReason, note?: string) {
  for (const [id, date] of FOUR)
    await who.put(`/api/sessions/${id}/log`).send({ status: 'done', date }).expect(200)
  const partnerId = (await checkIn(who)).partner?.id ?? null
  return who.post('/api/check-ins/1').send({
    feel: 'right',
    reasons: { 'w1-cardio': reason },
    ...(note === undefined ? {} : { notes: { 'w1-cardio': note } }),
    partnerId,
  })
}

describe('invitations', () => {
  it('are one-way, and each side is told', async () => {
    await invite(ann, 'ben').expect(204)
    expect((await partners(ann)).invited?.name).toBe('Ben')
    const [n] = (await news(ben)).items
    expect(n).toMatchObject({ type: 'invitation', name: 'Ann', read: false })
    await act(ben, `/partners/invitations/${n?.invitationId ?? ''}/accept`).expect(204)

    expect(await partners(ann)).toMatchObject({ partner: { name: 'Ben' }, invited: null, reviewing: [] })
    expect(await partners(ben)).toMatchObject({
      partner: null,
      invitations: [],
      reviewing: [{ name: 'Ann' }],
    })
    expect(await types(ann)).toEqual(['invitation-accepted'])

    // Ben may review several people and still ask for a partner of his own.
    await pair(cat, ben, 'Ben')
    await pair(ben, ann, 'Ann')
    expect((await partners(ben)).reviewing).toHaveLength(2)
  })

  it('can be tapped repeatedly without doing anything twice', async () => {
    await Promise.all([invite(ann, 'Ben').expect(204), invite(ann, 'Ben').expect(204)])
    expect((await partners(ben)).invitations).toHaveLength(1)
    const id = (await partners(ben)).invitations[0]?.id ?? ''
    await act(ben, `/partners/invitations/${id}/accept`).expect(204)
    await act(ben, `/partners/invitations/${id}/accept`).expect(204)
    expect(await types(ben)).toEqual(['invitation'])
    expect(await types(ann)).toEqual(['invitation-accepted'])
  })

  it('go to one person at a time, and only to people on the leaderboard', async () => {
    await invite(ann, 'Ann').expect(400)
    await invite(ann, 'Nobody').expect(404)
    await invite(ann, 'user-ben').expect(404)
    await cat.put('/api/profile').send({ displayName: 'Cat', showOnLeaderboard: false }).expect(200)
    await invite(ann, 'Cat').expect(404)
    await invite(ann, 'Ben').expect(204)
    await cat.put('/api/profile').send({ displayName: 'Cat', showOnLeaderboard: true }).expect(200)
    await invite(ann, 'Cat').expect(409)
  })

  it('can only be answered by the invited person and cancelled by the sender', async () => {
    await invite(ann, 'Ben').expect(204)
    const id = (await partners(ann)).invited?.id ?? ''
    for (const who of [ann, cat]) {
      await act(who, `/partners/invitations/${id}/accept`).expect(404)
      await act(who, `/partners/invitations/${id}/decline`).expect(404)
    }
    await act(ben, `/partners/invitations/${id}/cancel`).expect(404)
    await act(ann, `/partners/invitations/${id}/cancel`).expect(204)
    expect(await types(ben)).toEqual([])
    await act(ben, `/partners/invitations/${id}/accept`).expect(409)
  })

  it('cannot be repeated for 7 days after a decline', async () => {
    await invite(ann, 'Ben').expect(204)
    const id = (await partners(ann)).invited?.id ?? ''
    await act(ben, `/partners/invitations/${id}/decline`).expect(204)
    expect(await types(ann)).toEqual(['invitation-declined'])
    later(6.9)
    await invite(ann, 'Ben').expect(409)
    await invite(cat, 'Ben').expect(204)
    later(0.2)
    await invite(ann, 'Ben').expect(204)
  })

  it('are limited to five a day', async () => {
    for (let i = 0; i < 5; i++) {
      await invite(ann, 'Ben').expect(204)
      await act(ann, `/partners/invitations/${(await partners(ann)).invited?.id ?? ''}/cancel`).expect(204)
    }
    await invite(ann, 'Ben').expect(429)
    later(1.1)
    await invite(ann, 'Ben').expect(204)
  })

  it('need the policy accepted, and declining it ends every partnership', async () => {
    await pair()
    const dan = await player('Dan')
    await dan.post('/api/auth/consent').send({ decision: 'decline', version: POLICY_VERSION }).expect(200)
    const back = request.agent(t.app)
    await back.post('/api/auth/login').send({ username: 'user-dan', password: PASSWORD }).expect(200)
    await invite(back, 'Cat').expect(403)

    await ann.put('/api/profile').send({ displayName: null, showOnLeaderboard: false }).expect(400)
    await ben.post('/api/auth/consent').send({ decision: 'decline', version: POLICY_VERSION }).expect(200)
    expect((await partners(ann)).partner).toBeNull()
  })
})

describe('reviewing an excuse', () => {
  it('shares only the workout, date, reason and note', async () => {
    await pair()
    await ann.put('/api/body/weight/2027-01-02').send({ value: 91.3 }).expect(200)
    const res = await missTheRun(ann, 'time', '  Late shift  ')
    expect(res.status).toBe(200)
    expect(res.body.pot).toBe(0)
    const [item] = await reviews(ben)
    expect(item).toEqual({
      id: item?.id,
      round: 1,
      name: 'Ann',
      workout: 'Cardio',
      date: '2026-12-29',
      reason: 'time',
      note: 'Late shift',
    })
    expect(await types(ben)).toEqual(['excuses-to-review', 'invitation'])
    expect(await reviews(ann)).toEqual([])
    expect(await reviews(cat)).toEqual([])
  })

  it('runs the whole flow: not this time, one more look, approved', async () => {
    await pair()
    await missTheRun(ann, 'ill')
    const id = (await reviews(ben))[0]?.id ?? ''
    expect((await checkIn(ann)).unfinished[0]?.log?.review).toMatchObject({ state: 'waiting' })
    expect([await pot(ann), await xp(ann, 'Ann')]).toEqual([0, FOUR_XP])

    await decide(ben, id, 'declined').expect(204)
    await decide(ben, id, 'declined').expect(204)
    await decide(ben, id, 'approved').expect(409)
    expect([await pot(ann), await xp(ann, 'Ann')]).toEqual([100, FOUR_XP])
    expect(await reviews(ben)).toEqual([])

    await act(ann, `/reviews/${id}/second-look`).expect(204)
    await act(ann, `/reviews/${id}/second-look`).expect(204)
    expect(await pot(ann)).toBe(0)
    // A late tap on the first look must not settle the second.
    await decide(ben, id, 'declined', 1).expect(409)
    await decide(ben, id, 'approved', 2).expect(204)
    expect([await pot(ann), await xp(ann, 'Ann')]).toEqual([0, FOUR_XP + 50])
    await act(ann, `/reviews/${id}/second-look`).expect(204)
    expect(await reviews(ben)).toEqual([])
    expect(await types(ann)).toEqual(['excuse-approved', 'excuse-declined', 'invitation-accepted'])
    expect(await types(ben)).toEqual(['second-look', 'excuses-to-review', 'invitation'])
  })

  it('makes the second decision final', async () => {
    await pair()
    await missTheRun(ann, 'bored')
    const id = (await reviews(ben))[0]?.id ?? ''
    await decide(ben, id, 'declined').expect(204)
    await act(ann, `/reviews/${id}/second-look`).expect(204)
    await decide(ben, id, 'declined', 2).expect(204)
    await act(ann, `/reviews/${id}/second-look`)
    expect((await checkIn(ann)).unfinished[0]?.log?.review).toMatchObject({
      state: 'declined',
      canAskAgain: false,
    })
    expect(await pot(ann)).toBe(100)
  })

  it.each([
    ['ill', 'approved', 0, 50],
    ['ill', 'declined', 100, 0],
    ['circumstances', 'approved', 0, 50],
    ['time', 'approved', 0, 0],
    ['bored', 'declined', 100, 0],
    ['sore', 'declined', 100, 0],
  ] as const)('%s, %s: R%i and %i bonus XP', async (reason, decision, rand, bonus) => {
    await pair()
    const res = await missTheRun(ann, reason)
    // The level never waits, and illness always pauses.
    expect(res.body.result).toBe(reason === 'ill' ? 'pause' : 'advance')
    await decide(ben, (await reviews(ben))[0]?.id ?? '', decision).expect(204)
    expect([await pot(ann), await xp(ann, 'Ann')]).toEqual([rand, FOUR_XP + bonus])
    expect((await checkIn(ann)).submitted?.result).toBe(res.body.result)
  })

  it('refuses the owner, a third person, a former partner and a signed-out request', async () => {
    const link = await pair()
    await pair(cat, ann, 'Ann')
    await missTheRun(ann, 'time')
    const id = (await reviews(ben))[0]?.id ?? ''
    await decide(ann, id, 'approved').expect(404)
    await decide(cat, id, 'approved').expect(404)
    await act(cat, `/reviews/${id}/second-look`).expect(404)
    await act(ben, `/reviews/${id}/second-look`).expect(404)
    await act(cat, `/partners/${link}/end`).expect(404)
    await request(t.app).get('/api/reviews').expect(401)
    await act(ben, `/partners/${link}/end`).expect(204)
    await decide(ben, id, 'declined').expect(409)
    expect(await pot(ann)).toBe(0)
  })

  it('closes at R0 after 3 days, once, and keeps the bonus for a valid reason', async () => {
    await pair()
    await missTheRun(ann, 'ill')
    const id = (await reviews(ben))[0]?.id ?? ''
    later(2.9)
    expect(await types(ann)).toEqual(['invitation-accepted'])
    later(0.2)
    expect(await reviews(ben)).toEqual([])
    await decide(ben, id, 'declined').expect(409)
    expect((await checkIn(ann)).unfinished[0]?.log?.review).toMatchObject({ state: 'unreviewed' })
    expect([await pot(ann), await xp(ann, 'Ann')]).toEqual([0, FOUR_XP + 50])
    await news(ann)
    expect(await types(ann)).toEqual(['excuse-unreviewed', 'invitation-accepted'])
  })

  it('closes waiting excuses at R0 when either person ends it, but keeps decisions', async () => {
    const link = await pair()
    await missTheRun(ann, 'bored')
    await act(ann, `/partners/${link}/end`).expect(204)
    await act(ann, `/partners/${link}/end`).expect(204)
    expect((await checkIn(ann)).unfinished[0]?.log?.review?.state).toBe('unreviewed')
    expect(await pot(ann)).toBe(0)
    expect(await types(ann)).toContain('excuse-unreviewed')
    expect(await types(ben)).toEqual(['invitation'])

    await pair(cat, ben, 'Ben')
    await missTheRun(cat, 'bored')
    await decide(ben, (await reviews(ben))[0]?.id ?? '', 'declined').expect(204)
    await act(ben, `/partners/${(await partners(cat)).partner?.id ?? ''}/end`).expect(204)
    expect(await pot(cat)).toBe(100)
    expect((await checkIn(cat)).unfinished[0]?.log?.review?.canAskAgain).toBe(false)
  })
})

describe('around the check-in', () => {
  it('keeps the automatic rules without a partner', async () => {
    const res = await missTheRun(ann, 'bored', 'Just for me')
    expect(res.body.pot).toBe(100)
    const [missed] = (await checkIn(ann)).unfinished
    expect(missed?.log).toMatchObject({ reason: 'bored', note: 'Just for me' })
    expect(missed?.log?.review).toBeUndefined()
    // Finding a partner later does not send old excuses to them.
    await pair()
    expect(await reviews(ben)).toEqual([])
    expect(await pot(ann)).toBe(100)
  })

  it('refuses to share with a partner the person was not shown', async () => {
    await pair()
    const body = { feel: 'right', reasons: {} as Record<string, string> }
    for (const s of (await checkIn(ann)).unfinished) body.reasons[s.id] = 'time'
    await ann.post('/api/check-ins/1').send(body).expect(409)
    await ann
      .post('/api/check-ins/1')
      .send({ ...body, notes: { 'w1-cardio': 'x'.repeat(201) } })
      .expect(400)
  })

  it('can be undone until the partner answers', async () => {
    await pair()
    await missTheRun(ann, 'time')
    await ann.delete('/api/check-ins/1').expect(200)
    expect(await reviews(ben)).toEqual([])
    expect(await types(ben)).toEqual(['invitation'])
    await missTheRun(ann, 'bored')
    await ann.put('/api/sessions/w1-cardio/log').send({ status: 'done', date: '2026-12-29' }).expect(409)
    await decide(ben, (await reviews(ben))[0]?.id ?? '', 'declined').expect(204)
    expect((await checkIn(ann)).canUndo).toBe(false)
    await ann.delete('/api/check-ins/1').expect(409)
  })

  it('keeps reviews out of backups, and a restore does not erase a decision', async () => {
    await pair()
    await missTheRun(ann, 'bored')
    const backup = (await ann.get('/api/backup').expect(200)).body as { data: { logs: object[] } }
    expect(JSON.stringify(backup)).not.toContain('review')
    await decide(ben, (await reviews(ben))[0]?.id ?? '', 'declined').expect(204)
    await ann.post('/api/restore').send(backup).expect(200)
    expect(await pot(ann)).toBe(100)
  })
})

describe('notifications', () => {
  it('are marked read by their owner only', async () => {
    await invite(ann, 'Ben').expect(204)
    const { unread, items } = await news(ben)
    expect(unread).toBe(1)
    const ids = items.map((n) => n.id)
    await ann.post('/api/notifications/read').send({ ids }).expect(204)
    expect((await news(ben)).unread).toBe(1)
    await ben.post('/api/notifications/read').send({ ids }).expect(204)
    expect(await news(ben)).toMatchObject({ unread: 0, items: [{ read: true }] })
  })

  it('are fictional and read-only in the demo', async () => {
    await seedDemo(t.db)
    const demo = request.agent(t.app)
    await demo.post('/api/auth/demo').send({}).expect(200)
    const text = JSON.stringify([await partners(demo), await reviews(demo), await news(demo)])
    expect(text).not.toMatch(/Ann|Ben|Cat/)
    await invite(demo, 'Ben').expect(403)
    await demo.post('/api/notifications/read').send({ ids: [] }).expect(403)
    await invite(ann, 'Demo Runner').expect(404)
  })
})
