import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import request from 'supertest'
import { afterAll } from 'vitest'
import { createApp } from '../src/app.js'
import { createDb, type Db } from '../src/db/client.js'
import { runMigrations } from '../src/db/migrate.js'
import { authRepository } from '../src/repositories/auth.js'
import { hashPassword } from '../src/services/passwords.js'

/** Fictional credentials, only ever used against a throwaway test database. */
export const OWNER = { username: 'test-player', password: 'correct horse battery' }

export interface TestApp {
  db: Db
  app: ReturnType<typeof createApp>
  clock: { now: Date }
  owner: () => Promise<ReturnType<typeof request.agent>>
}

/** A fresh database file, migrated, with one owner. The clock can be moved by a test. */
export async function setup(now = '2027-01-12T18:00:00Z'): Promise<TestApp> {
  const dir = mkdtempSync(join(tmpdir(), 'p80-test-'))
  afterAll(() => {
    rmSync(dir, { recursive: true, force: true })
  })
  const db = createDb(`file:${join(dir, 'test.db')}`)
  await runMigrations(db)
  await authRepository(db).createAccount({
    username: OWNER.username,
    passwordHash: await hashPassword(OWNER.password),
    role: 'owner',
    timeZone: 'UTC',
  })
  const clock = { now: new Date(now) }
  const app = createApp({
    db,
    config: { cookieSecure: false, trustProxy: false },
    now: () => clock.now,
    log: () => {},
  })
  return {
    db,
    app,
    clock,
    async owner() {
      const agent = request.agent(app)
      await agent.post('/api/auth/login').send(OWNER).expect(200)
      return agent
    },
  }
}
