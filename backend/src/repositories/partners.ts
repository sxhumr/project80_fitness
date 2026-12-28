import { randomUUID } from 'node:crypto'
import { and, count, desc, eq, exists, gt, isNull, lte, inArray, ne, notExists, or, sql } from 'drizzle-orm'
import type { MissReason, NotificationType, ReviewDecision } from '@project80/shared'
import type { Db } from '../db/client.js'
import { accounts, excuseReviews, notifications, partnerLinks, sessionLogs } from '../db/schema.js'

export type LinkRow = typeof partnerLinks.$inferSelect

export interface NewNotification {
  accountId: number
  actorId: number
  type: NotificationType
  key: string
  linkId: string
  sessionId?: string
  createdAt: Date
}

/**
 * Partnerships, reviews and notifications. These cross accounts on purpose, so every query names whose side
 * it is on, and every change states the condition it needs in the same statement.
 */
export function partnersRepository(db: Db) {
  /** The review's link is active and `partnerId` is its partner. */
  const reviewedBy = (partnerId: number) =>
    exists(
      db
        .select({ id: partnerLinks.id })
        .from(partnerLinks)
        .where(
          and(
            eq(partnerLinks.id, excuseReviews.linkId),
            eq(partnerLinks.partnerId, partnerId),
            eq(partnerLinks.status, 'active'),
          ),
        ),
    )
  const stillMissed = exists(
    db
      .select({ id: sessionLogs.sessionId })
      .from(sessionLogs)
      .where(
        and(
          eq(sessionLogs.accountId, excuseReviews.accountId),
          eq(sessionLogs.sessionId, excuseReviews.sessionId),
          eq(sessionLogs.status, 'missed'),
        ),
      ),
  )

  return {
    /** Only people on the leaderboard can be found, so this reveals nobody who is hidden. */
    async findVisible(displayNameKey: string): Promise<{ id: number } | undefined> {
      return db
        .select({ id: accounts.id })
        .from(accounts)
        .where(
          and(
            eq(accounts.displayNameKey, displayNameKey),
            eq(accounts.showOnLeaderboard, true),
            ne(accounts.role, 'demo'),
          ),
        )
        .get()
    },

    /** Every open link this account is part of, on either side, with the other person's name. */
    async openLinks(accountId: number) {
      return db
        .select({
          id: partnerLinks.id,
          status: partnerLinks.status,
          requesterId: partnerLinks.requesterId,
          partnerId: partnerLinks.partnerId,
          name: accounts.displayName,
        })
        .from(partnerLinks)
        .innerJoin(
          accounts,
          or(
            and(eq(partnerLinks.requesterId, accountId), eq(accounts.id, partnerLinks.partnerId)),
            and(eq(partnerLinks.partnerId, accountId), eq(accounts.id, partnerLinks.requesterId)),
          ),
        )
        .where(inArray(partnerLinks.status, ['pending', 'active']))
        .orderBy(partnerLinks.createdAt)
    },

    async invitationsSince(requesterId: number, since: Date): Promise<number> {
      const row = await db
        .select({ n: count() })
        .from(partnerLinks)
        .where(and(eq(partnerLinks.requesterId, requesterId), gt(partnerLinks.createdAt, since)))
        .get()
      return row?.n ?? 0
    },

    async declinedSince(requesterId: number, partnerId: number, since: Date): Promise<Date | null> {
      const row = await db
        .select({ at: partnerLinks.respondedAt })
        .from(partnerLinks)
        .where(
          and(
            eq(partnerLinks.requesterId, requesterId),
            eq(partnerLinks.partnerId, partnerId),
            eq(partnerLinks.status, 'declined'),
            gt(partnerLinks.respondedAt, since),
          ),
        )
        .orderBy(desc(partnerLinks.respondedAt))
        .get()
      return row?.at ?? null
    },

    /** Returns null when the requester already has an open invitation or a partner. */
    async invite(requesterId: number, partnerId: number, createdAt: Date): Promise<string | null> {
      const id = randomUUID()
      const added = await db
        .insert(partnerLinks)
        .values({ id, requesterId, partnerId, status: 'pending', createdAt })
        .onConflictDoNothing()
        .returning({ id: partnerLinks.id })
      return added[0]?.id ?? null
    },

    /** A link, only for someone who is part of it. */
    async findLink(id: string, accountId: number): Promise<LinkRow | undefined> {
      return db.query.partnerLinks.findFirst({
        where: and(
          eq(partnerLinks.id, id),
          or(eq(partnerLinks.requesterId, accountId), eq(partnerLinks.partnerId, accountId)),
        ),
      })
    },

    /** Only the invited person can answer, and only while the invitation is open. */
    async answer(id: string, partnerId: number, status: 'active' | 'declined', at: Date): Promise<boolean> {
      const changed = await db
        .update(partnerLinks)
        .set({ status, respondedAt: at })
        .where(
          and(
            eq(partnerLinks.id, id),
            eq(partnerLinks.partnerId, partnerId),
            eq(partnerLinks.status, 'pending'),
          ),
        )
        .returning({ id: partnerLinks.id })
      return changed.length === 1
    },

    async cancel(id: string, requesterId: number): Promise<boolean> {
      const changed = await db
        .update(partnerLinks)
        .set({ status: 'cancelled' })
        .where(
          and(
            eq(partnerLinks.id, id),
            eq(partnerLinks.requesterId, requesterId),
            eq(partnerLinks.status, 'pending'),
          ),
        )
        .returning({ id: partnerLinks.id })
      return changed.length === 1
    },

    async end(id: string, accountId: number, at: Date): Promise<boolean> {
      const changed = await db
        .update(partnerLinks)
        .set({ status: 'ended', endedAt: at })
        .where(
          and(
            eq(partnerLinks.id, id),
            or(eq(partnerLinks.requesterId, accountId), eq(partnerLinks.partnerId, accountId)),
            eq(partnerLinks.status, 'active'),
          ),
        )
        .returning({ id: partnerLinks.id })
      return changed.length === 1
    },

    /** The excuses waiting for this partner: the workout, reason and note, and no other training data. */
    async waitingFor(
      partnerId: number,
      now: Date,
    ): Promise<
      {
        id: string
        round: number
        name: string | null
        sessionId: string
        date: string
        reason: MissReason | null
        note: string | null
      }[]
    > {
      return db
        .select({
          id: excuseReviews.id,
          round: excuseReviews.round,
          name: accounts.displayName,
          sessionId: excuseReviews.sessionId,
          date: sessionLogs.date,
          reason: sessionLogs.reason,
          note: sessionLogs.note,
        })
        .from(excuseReviews)
        .innerJoin(accounts, eq(accounts.id, excuseReviews.accountId))
        .innerJoin(
          sessionLogs,
          and(
            eq(sessionLogs.accountId, excuseReviews.accountId),
            eq(sessionLogs.sessionId, excuseReviews.sessionId),
            eq(sessionLogs.status, 'missed'),
          ),
        )
        .where(and(reviewedBy(partnerId), isNull(excuseReviews.decision), gt(excuseReviews.dueAt, now)))
        .orderBy(sessionLogs.date)
    },

    async decide(id: string, partnerId: number, round: number, decision: ReviewDecision, now: Date) {
      const changed = await db
        .update(excuseReviews)
        .set({ decision })
        .where(
          and(
            eq(excuseReviews.id, id),
            eq(excuseReviews.round, round),
            isNull(excuseReviews.decision),
            gt(excuseReviews.dueAt, now),
            ne(excuseReviews.accountId, partnerId),
            reviewedBy(partnerId),
            stillMissed,
          ),
        )
        .returning({ id: excuseReviews.id })
      return changed.length === 1
    },

    /** Reopens a "Not this time", once, while the partnership is active. */
    async askAgain(id: string, accountId: number, dueAt: Date): Promise<boolean> {
      const changed = await db
        .update(excuseReviews)
        .set({ decision: null, round: 2, dueAt })
        .where(
          and(
            eq(excuseReviews.id, id),
            eq(excuseReviews.accountId, accountId),
            eq(excuseReviews.decision, 'declined'),
            eq(excuseReviews.round, 1),
            stillMissed,
            exists(
              db
                .select({ id: partnerLinks.id })
                .from(partnerLinks)
                .where(and(eq(partnerLinks.id, excuseReviews.linkId), eq(partnerLinks.status, 'active'))),
            ),
          ),
        )
        .returning({ id: excuseReviews.id })
      return changed.length === 1
    },

    /** A review with its link, only for the person it is about or their partner. */
    async findReview(id: string, accountId: number) {
      return db
        .select({
          id: excuseReviews.id,
          accountId: excuseReviews.accountId,
          sessionId: excuseReviews.sessionId,
          decision: excuseReviews.decision,
          round: excuseReviews.round,
          linkId: partnerLinks.id,
          partnerId: partnerLinks.partnerId,
        })
        .from(excuseReviews)
        .innerJoin(partnerLinks, eq(partnerLinks.id, excuseReviews.linkId))
        .where(
          and(
            eq(excuseReviews.id, id),
            or(eq(excuseReviews.accountId, accountId), eq(partnerLinks.partnerId, accountId)),
          ),
        )
        .get()
    },

    async notify(n: NewNotification): Promise<void> {
      await db
        .insert(notifications)
        .values({ id: randomUUID(), ...n })
        .onConflictDoNothing()
    },

    async forgetNotification(key: string): Promise<void> {
      await db.delete(notifications).where(eq(notifications.key, key))
    },

    /** Excuses that closed without an answer and that their owner has not been told about yet. */
    async untoldLapses(accountId: number, now: Date) {
      return db
        .select({
          id: excuseReviews.id,
          round: excuseReviews.round,
          sessionId: excuseReviews.sessionId,
          dueAt: excuseReviews.dueAt,
          linkId: partnerLinks.id,
          partnerId: partnerLinks.partnerId,
          endedAt: partnerLinks.endedAt,
        })
        .from(excuseReviews)
        .innerJoin(partnerLinks, eq(partnerLinks.id, excuseReviews.linkId))
        .where(
          and(
            eq(excuseReviews.accountId, accountId),
            isNull(excuseReviews.decision),
            or(lte(excuseReviews.dueAt, now), ne(partnerLinks.status, 'active')),
            stillMissed,
            notExists(
              db
                .select({ id: notifications.id })
                .from(notifications)
                .where(
                  sql`${notifications.key} = 'excuse-unreviewed:' || ${excuseReviews.id} || ':' || ${excuseReviews.round}`,
                ),
            ),
          ),
        )
    },

    async listNotifications(accountId: number, limit: number) {
      return db
        .select({
          id: notifications.id,
          type: notifications.type,
          name: accounts.displayName,
          linkId: notifications.linkId,
          link: partnerLinks.status,
          key: notifications.key,
          sessionId: notifications.sessionId,
          createdAt: notifications.createdAt,
          readAt: notifications.readAt,
        })
        .from(notifications)
        .innerJoin(accounts, eq(accounts.id, notifications.actorId))
        .innerJoin(partnerLinks, eq(partnerLinks.id, notifications.linkId))
        .where(
          and(
            eq(notifications.accountId, accountId),
            // Once a partnership ends there is nothing left to review, so do not ask for it.
            or(
              sql`${notifications.type} not in ('excuses-to-review', 'second-look')`,
              eq(partnerLinks.status, 'active'),
            ),
          ),
        )
        .orderBy(desc(notifications.createdAt))
        .limit(limit)
    },

    async markRead(accountId: number, ids: string[], at: Date): Promise<void> {
      if (ids.length === 0) return
      await db
        .update(notifications)
        .set({ readAt: at })
        .where(
          and(
            eq(notifications.accountId, accountId),
            inArray(notifications.id, ids),
            isNull(notifications.readAt),
          ),
        )
    },
  }
}

export type PartnersRepository = ReturnType<typeof partnersRepository>
