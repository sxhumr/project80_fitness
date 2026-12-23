import { and, eq, lt } from 'drizzle-orm'
import type { Db } from '../db/client.js'
import { accounts, authSessions, loginAttempts, settings } from '../db/schema.js'

export type Account = typeof accounts.$inferSelect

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

    async setPassword(accountId: number, passwordHash: string): Promise<void> {
      await db.update(accounts).set({ passwordHash }).where(eq(accounts.id, accountId))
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

    async deleteSessionsFor(accountId: number): Promise<void> {
      await db.delete(authSessions).where(eq(authSessions.accountId, accountId))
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
      await db.delete(loginAttempts).where(and(lt(loginAttempts.windowStartedAt, before)))
    },
  }
}

export type AuthRepository = ReturnType<typeof authRepository>
