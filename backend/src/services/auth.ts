import { createHash, randomBytes } from 'node:crypto'
import type { Me } from '@project80/shared'
import { HttpError } from '../http/errors.js'
import type { Account, AuthRepository } from '../repositories/auth.js'
import { hashPassword, verifyPassword } from './passwords.js'

const MINUTE = 60_000
export const OWNER_SESSION_MS = 30 * 24 * 60 * MINUTE
export const DEMO_SESSION_MS = 2 * 60 * MINUTE

/** Five wrong passwords in 15 minutes lock that address and that username for the rest of the window. */
export const LOGIN_LIMIT = { max: 5, windowMs: 15 * MINUTE }
/** Demo sessions are cheap but not free: each one is a database row. */
export const DEMO_LIMIT = { max: 20, windowMs: 60 * MINUTE }

const sha256 = (value: string) => createHash('sha256').update(value).digest('hex')

/** A real hash, so a login for an unknown user costs the same time as one for the owner. */
let dummyHash: Promise<string> | undefined

export interface IssuedSession {
  token: string
  expiresAt: Date
  me: Me
}

const toMe = (a: Pick<Account, 'username' | 'role'>): Me => ({
  username: a.username,
  role: a.role,
  readOnly: a.role === 'demo',
})

export function authService(repo: AuthRepository, now: () => Date) {
  async function hit(key: string, limit: { max: number; windowMs: number }): Promise<void> {
    const at = now()
    const attempt = await repo.getAttempt(key)
    const fresh = !attempt || at.getTime() - attempt.windowStartedAt.getTime() >= limit.windowMs
    await repo.saveAttempt(key, fresh ? 1 : attempt.count + 1, fresh ? at : attempt.windowStartedAt)
  }

  async function assertNotLimited(key: string, limit: { max: number; windowMs: number }): Promise<void> {
    const attempt = await repo.getAttempt(key)
    if (!attempt) return
    const elapsed = now().getTime() - attempt.windowStartedAt.getTime()
    if (elapsed < limit.windowMs && attempt.count >= limit.max) {
      const retryAfter = Math.ceil((limit.windowMs - elapsed) / 1000)
      throw new HttpError(429, 'rate_limited', 'Too many attempts. Try again later.', {
        'Retry-After': String(retryAfter),
      })
    }
  }

  async function issue(account: Account, ttl: number): Promise<IssuedSession> {
    const token = randomBytes(32).toString('base64url')
    const at = now()
    const expiresAt = new Date(at.getTime() + ttl)
    await repo.createSession(sha256(token), account.id, expiresAt, at)
    return { token, expiresAt, me: toMe(account) }
  }

  return {
    async login(username: string, password: string, ip: string): Promise<IssuedSession> {
      const keys = [`ip:${ip}`, `user:${username.toLowerCase()}`]
      for (const key of keys) await assertNotLimited(key, LOGIN_LIMIT)

      const account = await repo.findAccountByUsername(username)
      dummyHash ??= hashPassword(randomBytes(16).toString('hex'))
      const ok =
        account?.role === 'owner' && account.passwordHash
          ? await verifyPassword(account.passwordHash, password)
          : (await verifyPassword(await dummyHash, password)) && false

      if (!ok || !account) {
        for (const key of keys) await hit(key, LOGIN_LIMIT)
        throw new HttpError(401, 'bad_credentials', 'That username and password do not match')
      }
      await repo.clearAttempt(`user:${username.toLowerCase()}`)
      await repo.deleteExpiredSessions(now())
      return issue(account, OWNER_SESSION_MS)
    },

    async startDemo(ip: string): Promise<IssuedSession> {
      const key = `demo:${ip}`
      await assertNotLimited(key, DEMO_LIMIT)
      const demo = await repo.findAccountByRole('demo')
      if (!demo) throw new HttpError(503, 'demo_unavailable', 'The demo has not been set up on this server')
      await hit(key, DEMO_LIMIT)
      return issue(demo, DEMO_SESSION_MS)
    },

    async resolveSession(
      token: string,
    ): Promise<{ sessionId: string; account: Pick<Account, 'id' | 'username' | 'role'> } | null> {
      const id = sha256(token)
      const found = await repo.findSession(id)
      if (!found) return null
      if (found.session.expiresAt.getTime() <= now().getTime()) {
        await repo.deleteSession(id)
        return null
      }
      const { id: accountId, username, role } = found.account
      return { sessionId: id, account: { id: accountId, username, role } }
    },

    async logout(sessionId: string): Promise<void> {
      await repo.deleteSession(sessionId)
    },

    me: toMe,
  }
}

export type AuthService = ReturnType<typeof authService>
