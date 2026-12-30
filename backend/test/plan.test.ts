import { describe, expect, it } from 'vitest'
import { POLICY_VERSION } from '@project80/shared'
import { authRepository } from '../src/repositories/auth.js'
import { gameRepository } from '../src/repositories/game.js'
import { gameService } from '../src/services/game.js'
import { OWNER, setup } from './helpers.js'

describe('starting the yoga plan', () => {
  it('clears the old records, starts at day 1 and only takes yoga sessions', async () => {
    const t = await setup('2026-12-30T18:00:00Z')
    const me = await t.owner()
    await me.put('/api/walks/2026-12-30').send({ minutes: 30 }).expect(200)
    await me.put('/api/sessions/w2-cardio/log').send({ status: 'done', date: '2026-12-30' }).expect(200)
    await me.put('/api/settings').send({ targetWeight: 60, timeZone: 'UTC' }).expect(200)

    const account = await authRepository(t.db).findAccountByUsername(OWNER.username)
    const start = (plan: 'yoga' | 'standard') =>
      gameService(gameRepository(t.db, account!.id), () => t.clock.now).startPlan(plan, '2026-12-30')
    await start('yoga')

    const { body: state } = await me.get('/api/state').expect(200)
    expect(state).toMatchObject({
      campaign: { plan: 'yoga', start: '2026-12-30', end: '2027-02-07' },
      dayNumber: 1,
      week: 1,
      xp: 0,
      doneSessions: 0,
      totalSessions: 29,
      walkToday: null,
      mission: { id: 'w1-yogaFlow', title: 'Yoga flow' },
    })
    expect((await me.get('/api/settings')).body.targetWeight).toBe(60)

    await me.get('/api/sessions/w1-cardio').expect(404)
    const { body: flow } = await me.get('/api/sessions/w1-yogaFlow').expect(200)
    expect(flow).toMatchObject({ rounds: 2, run: null, exercises: { length: 7 } })
    const log = { status: 'done', date: '2026-12-30', details: { rounds: 2 } }
    const { body: xp } = await me.put('/api/sessions/w1-yogaFlow/log').send(log).expect(200)
    expect(xp.after).toBe(25)

    // Past the standard plan's last day, this one is still going.
    t.clock.now = new Date('2027-02-02T18:00:00Z')
    await me.post('/api/auth/login').send(OWNER).expect(200)
    expect((await me.get('/api/state')).body).toMatchObject({ dayNumber: 35, week: 5 })
    const { body: walk } = await me.get('/api/sessions/w5-longWalk').expect(200)
    expect(walk.run.totalMinutes).toBe(30)
    const boss = { date: '2027-02-02', attempt: { type: 'walk', minutes: 60 } }
    expect((await me.post('/api/bosses/5').send(boss).expect(200)).body.won).toBe(true)

    const consent = { decision: 'accept', version: POLICY_VERSION }
    await me.post('/api/auth/consent').send(consent).expect(200)
    await me.put('/api/profile').send({ displayName: 'Yogi', showOnLeaderboard: true }).expect(200)
    expect((await me.get('/api/leaderboard').expect(200)).body).toMatchObject([{ name: 'Yogi', xp: 40 }])

    await start('standard')
    expect((await me.get('/api/state')).body).toMatchObject({ campaign: { plan: 'standard' }, xp: 0 })
  })
})
