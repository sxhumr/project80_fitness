/**
 * The public demo: a fictional player, "Demo Runner", frozen on day 21 (Tue 12 Jan 2027).
 * Every number here is made up. The demo account cannot sign in with a password and the API refuses
 * all of its writes, so this seed is the only way its data changes.
 */
import type { Db } from '../db/client.js'
import { authRepository } from '../repositories/auth.js'
import { gameRepository } from '../repositories/game.js'
import { gameService } from '../services/game.js'

export const DEMO_USERNAME = 'demo'
export const DEMO_TODAY = '2027-01-12'

const sets = (exercise: string, kg: number, ...reps: number[]) => reps.map((r) => ({ exercise, kg, reps: r }))

export async function seedDemo(db: Db): Promise<void> {
  const auth = authRepository(db)
  const existing = await auth.findAccountByRole('demo')
  if (existing) await auth.deleteAccount(existing.id)
  const account = await auth.createAccount({
    username: DEMO_USERNAME,
    passwordHash: null,
    role: 'demo',
    timeZone: 'UTC',
    fixedToday: DEMO_TODAY,
  })

  const repo = gameRepository(db, account.id)
  const game = gameService(repo, () => new Date(`${DEMO_TODAY}T20:00:00Z`))

  await game.saveSettings({ targetWeight: 72, timeZone: 'UTC' })
  await game.saveBaseline({ date: '2026-12-23', weight: 78.4, waist: 88, plank: 40, pushUps: 14 })

  // Week 1: every session done.
  await game.logSession('w1-strengthB', {
    status: 'done',
    date: '2026-12-24',
    sets: [
      ...sets('Goblet squats', 12, 10, 10),
      ...sets('Leg press', 60, 10, 9),
      ...sets('Planks', 0, 40, 35),
    ],
  })
  await game.logSession('w1-home', { status: 'done', date: '2026-12-25', details: { rounds: 2 } })
  await game.logSession('w1-adventure', {
    status: 'done',
    date: '2026-12-26',
    minutes: 90,
    km: 6.5,
    details: { activity: 'Hike' },
    note: 'Up the koppie and back.',
  })
  await game.logSession('w1-strengthA', {
    status: 'done',
    date: '2026-12-28',
    sets: [...sets('Dumbbell bench press', 10, 12, 12), ...sets('Lat pulldown', 30, 12, 11)],
  })
  await game.logSession('w1-cardio', {
    status: 'done',
    date: '2026-12-29',
    minutes: 30,
    details: { intervalsSkipped: 0 },
  })
  await game.putWalk('2026-12-27', 45)
  await game.fightBoss(1, '2026-12-27', { type: 'walk', minutes: 45 })
  await game.putBody('weight', '2026-12-26', 78.1)
  await game.putBody('weight', '2026-12-28', 77.9)
  await game.submitCheckIn(1, { feel: 'right', reasons: {} })

  // Week 2: one home workout skipped for time.
  await game.logSession('w2-strengthB', {
    status: 'done',
    date: '2026-12-31',
    sets: [...sets('Goblet squats', 14, 10, 10), ...sets('Planks', 0, 45, 40)],
  })
  await game.logSession('w2-adventure', {
    status: 'done',
    date: '2027-01-02',
    minutes: 60,
    details: { activity: 'Cycle' },
  })
  await game.logSession('w2-strengthA', {
    status: 'done',
    date: '2027-01-04',
    sets: [...sets('Dumbbell bench press', 12, 10, 10), ...sets('Lat pulldown', 32, 10, 10)],
  })
  await game.logSession('w2-cardio', {
    status: 'done',
    date: '2027-01-05',
    minutes: 34,
    details: { intervalsSkipped: 0, longestJogMinutes: 1 },
  })
  await game.fightBoss(2, '2027-01-05', { type: 'intervals' })
  await game.putBody('weight', '2026-12-30', 77.6)
  await game.putBody('weight', '2027-01-01', 77.4)
  await game.putBody('weight', '2027-01-04', 77.3)
  await game.submitCheckIn(2, { feel: 'right', reasons: { 'w2-home': 'time' } })

  // Week 3 so far.
  await game.logSession('w3-strengthB', {
    status: 'done',
    date: '2027-01-07',
    sets: [...sets('Goblet squats', 14, 12, 11), ...sets('Planks', 0, 50, 45)],
  })
  await game.logSession('w3-home', { status: 'done', date: '2027-01-08', details: { rounds: 2 } })
  await game.logSession('w3-strengthA', {
    status: 'done',
    date: '2027-01-11',
    sets: [...sets('Dumbbell bench press', 12, 12, 12), ...sets('Lat pulldown', 32, 12, 11)],
  })
  await game.putBody('weight', '2027-01-07', 77.0)
  await game.putBody('weight', '2027-01-09', 76.8)
  await game.putBody('waist', '2027-01-09', 86.5)
}
