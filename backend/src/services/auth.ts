import { createHash, randomBytes } from 'node:crypto'
import {
  POLICY_VERSION,
  RETENTION,
  type ChangePasswordRequest,
  type ConsentDecision,
  type Me,
  type ProfileRequest,
} from '@project80/shared'
import { DEMO_DISPLAY_NAME } from '../demo/leaderboard.js'
import { HttpError, badRequest, conflict } from '../http/errors.js'
import type { Account, AuthRepository } from '../repositories/auth.js'
import { nameKey } from './names.js'
import { hashPassword, verifyPassword } from './passwords.js'

const MINUTE = 60_000
export const OWNER_SESSION_MS = RETENTION.ownerSessionDays * 24 * 60 * MINUTE
export const DEMO_SESSION_MS = RETENTION.demoSessionHours * 60 * MINUTE

/** Five wrong passwords in 15 minutes lock that address and that username for the rest of the window. */
export const LOGIN_LIMIT = { max: 5, windowMs: RETENTION.loginWindowMinutes * MINUTE }
/** Demo sessions are cheap but not free: each one is a database row. */
export const DEMO_LIMIT = { max: 20, windowMs: RETENTION.demoWindowMinutes * MINUTE }

const sha256 = (value: string) => createHash('sha256').update(value).digest('hex')

/** A real hash, so a login for an unknown user costs the same time as one for a real one. */
let dummyHash: Promise<string> | undefined

export interface IssuedSession {
  token: string
  expiresAt: Date
  me: Me
}

export type SessionAccount = Pick<Account, 'id' | 'username' | 'role' | 'displayName' | 'showOnLeaderboard'>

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

  /** A player answers once per policy version; each demo visitor answers once per demo session. */
  async function consentRequired(account: SessionAccount, sessionId: string): Promise<boolean> {
    const latest = await repo.latestConsent(account.id, account.role === 'demo' ? sessionId : null)
    return !(latest?.decision === 'accepted' && latest.policyVersion === POLICY_VERSION)
  }

  async function me(account: SessionAccount, sessionId: string): Promise<Me> {
    const demo = account.role === 'demo'
    return {
      username: account.username,
      role: account.role,
      readOnly: demo,
      displayName: demo ? DEMO_DISPLAY_NAME : account.displayName,
      showOnLeaderboard: demo || account.showOnLeaderboard,
      consent: { required: await consentRequired(account, sessionId), version: POLICY_VERSION },
    }
  }

  async function issue(account: Account, ttl: number): Promise<IssuedSession> {
    const token = randomBytes(32).toString('base64url')
    const at = now()
    const expiresAt = new Date(at.getTime() + ttl)
    const sessionId = sha256(token)
    await repo.createSession(sessionId, account.id, expiresAt, at)
    return { token, expiresAt, me: await me(account, sessionId) }
  }

  return {
    async login(username: string, password: string, ip: string): Promise<IssuedSession> {
      const keys = [`ip:${ip}`, `user:${username.toLowerCase()}`]
      for (const key of keys) await assertNotLimited(key, LOGIN_LIMIT)

      const account = await repo.findAccountByUsername(username)
      dummyHash ??= hashPassword(randomBytes(16).toString('hex'))
      const ok =
        account && account.role !== 'demo' && account.passwordHash
          ? await verifyPassword(account.passwordHash, password)
          : (await verifyPassword(await dummyHash, password)) && false

      if (!ok || !account) {
        for (const key of keys) await hit(key, LOGIN_LIMIT)
        throw new HttpError(401, 'bad_credentials', 'That username and password do not match')
      }
      await repo.clearAttempt(`user:${username.toLowerCase()}`)
      await repo.deleteExpiredSessions(now())
      // Counters older than the longest window serve no purpose, and they hold IP addresses.
      await repo.deleteStaleAttempts(
        new Date(now().getTime() - Math.max(LOGIN_LIMIT.windowMs, DEMO_LIMIT.windowMs)),
      )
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

    async resolveSession(token: string): Promise<{ sessionId: string; account: SessionAccount } | null> {
      const id = sha256(token)
      const found = await repo.findSession(id)
      if (!found) return null
      if (found.session.expiresAt.getTime() <= now().getTime()) {
        await repo.deleteSession(id)
        return null
      }
      const { id: accountId, username, role, displayName, showOnLeaderboard } = found.account
      return { sessionId: id, account: { id: accountId, username, role, displayName, showOnLeaderboard } }
    },

    async logout(sessionId: string): Promise<void> {
      await repo.deleteSession(sessionId)
    },

    me,

    /**
     * Changes the password after checking the current one, so an unlocked phone is not enough. Every device is
     * signed out and this one gets a new session. Wrong guesses count towards the sign-in limit.
     */
    async changePassword(account: SessionAccount, input: ChangePasswordRequest): Promise<IssuedSession> {
      if (account.role === 'demo') throw new HttpError(403, 'read_only', 'The demo is read-only')
      const key = `user:${account.username.toLowerCase()}`
      await assertNotLimited(key, LOGIN_LIMIT)
      const stored = await repo.findAccountByUsername(account.username)
      if (!stored?.passwordHash || !(await verifyPassword(stored.passwordHash, input.currentPassword))) {
        await hit(key, LOGIN_LIMIT)
        throw new HttpError(403, 'wrong_password', 'Your current password is not right')
      }
      if (input.newPassword === input.currentPassword)
        throw badRequest('Choose a password different from your current one')
      await repo.setPassword(stored.id, await hashPassword(input.newPassword))
      await repo.clearAttempt(key)
      return issue(stored, OWNER_SESSION_MS)
    },

    async requireConsent(account: SessionAccount, sessionId: string): Promise<void> {
      if (await consentRequired(account, sessionId))
        throw new HttpError(403, 'consent_required', 'Accept the cookie and data policy first')
    },

    /** Saves the display name and whether to appear on the leaderboard. */
    async saveProfile(account: SessionAccount, sessionId: string, input: ProfileRequest): Promise<Me> {
      const { displayName, showOnLeaderboard } = input
      if (showOnLeaderboard && displayName === null)
        throw badRequest('Choose a display name before you join the leaderboard')
      if (displayName === null && (await repo.hasOpenLink(account.id)))
        throw badRequest('Your accountability partner sees your display name, so keep one for now')
      if (displayName !== null && nameKey(displayName) === nameKey(account.username))
        throw badRequest('Your display name must be different from your username')
      // Turning it on shares data with other people, which the person must have read about first.
      if (showOnLeaderboard && (await consentRequired(account, sessionId)))
        throw new HttpError(403, 'consent_required', 'Accept the cookie and data policy first')

      const displayNameKey = displayName === null ? null : nameKey(displayName)
      const saved = await repo.saveProfile(account.id, { displayName, displayNameKey, showOnLeaderboard })
      if (!saved) throw conflict('That display name is taken')
      return me({ ...account, displayName, showOnLeaderboard }, sessionId)
    },

    /**
     * Records an answer to the cookie and data policy. Declining ends the session: the only cookie the app
     * sets is the one that keeps you signed in, so there is nothing optional to switch off instead.
     */
    async recordConsent(
      account: SessionAccount,
      sessionId: string,
      decision: ConsentDecision,
      version: string,
    ): Promise<{ signedOut: boolean }> {
      if (version !== POLICY_VERSION) {
        throw new HttpError(
          409,
          'policy_changed',
          'The policy has changed. Reload the page to read the new version.',
        )
      }
      // A demo visitor's answer is tied to their session; it is deleted when the session is.
      const declinedDemo = decision === 'declined' && account.role === 'demo'
      if (!declinedDemo) {
        await repo.addConsent({
          accountId: account.id,
          sessionId: account.role === 'demo' ? sessionId : null,
          decision,
          policyVersion: version,
          decidedAt: now(),
        })
      }
      if (decision === 'declined') {
        // Someone who no longer agrees to the policy must not stay visible to others.
        if (account.role !== 'demo') await repo.stopSharing(account.id, now())
        await repo.deleteSession(sessionId)
      }
      return { signedOut: decision === 'declined' }
    },
  }
}

export type AuthService = ReturnType<typeof authService>
