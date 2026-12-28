import { and, desc, eq, inArray, isNull, lt, ne, notExists, or } from 'drizzle-orm'
import { alias } from 'drizzle-orm/sqlite-core'
import type { ConsentDecision } from '@project80/shared'
import type { Db } from '../db/client.js'
import { accounts, authSessions, consents, loginAttempts, partnerLinks, settings } from '../db/schema.js'

export type Account = typeof accounts.$inferSelect

export interface NewPlayer {
  username: string
  passwordHash: string
  timeZone: string
  displayName: string | null
  displayNameKey: string | null
}

/** Accounts, login sessions and login rate limits. */
export function authRepository(db: Db) {
  return {
    async findAccountByUsername(username: string): Promise<Account | undefined> {
      return db.query.accounts.findFirst({ where: eq(accounts.username, username) })
    },

    async findAccountByRole(role: Account['role']): Promise<Account | undefined> {
      return db.query.accounts.findFirst({ where: eq(accounts.role, role) })
    },

    async createAccount(input: {
      username: string
      passwordHash: string | null
      role: Account['role']
      timeZone: string
      fixedToday?: string | null
    }): Promise<Account> {
      const [account] = await db
        .insert(accounts)
        .values({ username: input.username, passwordHash: input.passwordHash, role: input.role })
        .returning()
      if (!account) throw new Error('Account was not created')
      await db
        .insert(settings)
        .values({ accountId: account.id, timeZone: input.timeZone, fixedToday: input.fixedToday ?? null })
      return account
    },

    /** Creates every player with their settings, or none of them. */
    async createPlayers(players: NewPlayer[]): Promise<void> {
      await db.transaction(async (tx) => {
        for (const { timeZone, ...player } of players) {
          const [account] = await tx
            .insert(accounts)
            .values({ ...player, role: 'player' })
            .returning({ id: accounts.id })
          if (!account) throw new Error('Account was not created')
          await tx.insert(settings).values({ accountId: account.id, timeZone })
        }
      })
    },

    /** Usernames and display name keys already in use. */
    async listNames(): Promise<{ username: string; displayNameKey: string | null }[]> {
      return db
        .select({ username: accounts.username, displayNameKey: accounts.displayNameKey })
        .from(accounts)
    },

    /**
     * Saves the display name and leaderboard choice. Returns false when someone else has the name: the check
     * and the write are one statement, so two people cannot take it at the same moment.
     */
    async saveProfile(
      accountId: number,
      profile: { displayName: string | null; displayNameKey: string | null; showOnLeaderboard: boolean },
    ): Promise<boolean> {
      const other = alias(accounts, 'other')
      const free =
        profile.displayNameKey === null
          ? undefined
          : notExists(
              db
                .select({ id: other.id })
                .from(other)
                .where(and(eq(other.displayNameKey, profile.displayNameKey), ne(other.id, accountId))),
            )
      const saved = await db
        .update(accounts)
        .set(profile)
        .where(and(eq(accounts.id, accountId), free))
        .returning({ id: accounts.id })
      return saved.length === 1
    },

    /** Stops everything that shows this person's data to others: the leaderboard and partnerships. */
    async stopSharing(accountId: number, at: Date): Promise<void> {
      const mine = or(eq(partnerLinks.requesterId, accountId), eq(partnerLinks.partnerId, accountId))
      await db.batch([
        db.update(accounts).set({ showOnLeaderboard: false }).where(eq(accounts.id, accountId)),
        db
          .update(partnerLinks)
          .set({ status: 'ended', endedAt: at })
          .where(and(mine, eq(partnerLinks.status, 'active'))),
        db
          .update(partnerLinks)
          .set({ status: 'cancelled' })
          .where(and(mine, eq(partnerLinks.status, 'pending'))),
      ])
    },

    /** Whether someone sees this person's display name through an invitation or partnership. */
    async hasOpenLink(accountId: number): Promise<boolean> {
      const row = await db.query.partnerLinks.findFirst({
        where: and(
          or(eq(partnerLinks.requesterId, accountId), eq(partnerLinks.partnerId, accountId)),
          inArray(partnerLinks.status, ['pending', 'active']),
        ),
      })
      return row !== undefined
    },

    /** Replaces the password and signs out every device, both or neither. */
    async setPassword(accountId: number, passwordHash: string): Promise<void> {
      await db.batch([
        db.update(accounts).set({ passwordHash }).where(eq(accounts.id, accountId)),
        db.delete(authSessions).where(eq(authSessions.accountId, accountId)),
      ])
    },

    async deleteAccount(accountId: number): Promise<void> {
      await db.delete(accounts).where(eq(accounts.id, accountId))
    },

    async createSession(id: string, accountId: number, expiresAt: Date, now: Date): Promise<void> {
      await db.insert(authSessions).values({ id, accountId, expiresAt, createdAt: now })
    },

    async findSession(
      id: string,
    ): Promise<{ session: typeof authSessions.$inferSelect; account: Account } | undefined> {
      const row = await db
        .select({ session: authSessions, account: accounts })
        .from(authSessions)
        .innerJoin(accounts, eq(authSessions.accountId, accounts.id))
        .where(eq(authSessions.id, id))
        .get()
      return row
    },

    async deleteSession(id: string): Promise<void> {
      await db.delete(authSessions).where(eq(authSessions.id, id))
    },

    async deleteExpiredSessions(now: Date): Promise<void> {
      await db.delete(authSessions).where(lt(authSessions.expiresAt, now))
    },

    async getAttempt(key: string) {
      return db.query.loginAttempts.findFirst({ where: eq(loginAttempts.key, key) })
    },

    async saveAttempt(key: string, count: number, windowStartedAt: Date): Promise<void> {
      await db
        .insert(loginAttempts)
        .values({ key, count, windowStartedAt })
        .onConflictDoUpdate({ target: loginAttempts.key, set: { count, windowStartedAt } })
    },

    async clearAttempt(key: string): Promise<void> {
      await db.delete(loginAttempts).where(eq(loginAttempts.key, key))
    },

    async deleteStaleAttempts(before: Date): Promise<void> {
      await db.delete(loginAttempts).where(lt(loginAttempts.windowStartedAt, before))
    },

    /** The latest answer: the account's own for a player, the session's for a demo visitor. */
    async latestConsent(accountId: number, sessionId: string | null) {
      return db.query.consents.findFirst({
        where: and(
          eq(consents.accountId, accountId),
          sessionId === null ? isNull(consents.sessionId) : eq(consents.sessionId, sessionId),
        ),
        orderBy: [desc(consents.decidedAt), desc(consents.id)],
      })
    },

    async addConsent(input: {
      accountId: number
      sessionId: string | null
      decision: ConsentDecision
      policyVersion: string
      decidedAt: Date
    }): Promise<void> {
      await db.insert(consents).values(input)
    },
  }
}

export type AuthRepository = ReturnType<typeof authRepository>
