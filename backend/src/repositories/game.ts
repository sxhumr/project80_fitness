import { randomUUID } from 'node:crypto'
import { and, eq, inArray, isNull, like } from 'drizzle-orm'
import type { BatchItem } from 'drizzle-orm/batch'
import type { AnySQLiteColumn } from 'drizzle-orm/sqlite-core'
import { campaignFor, excuseStatus } from '@project80/shared'
import type {
  BodyEntry,
  BonusWalk,
  Campaign,
  CheckIn,
  HealthDay,
  LoggedSession,
  Performance,
  PlanId,
  Settings,
  Week,
} from '@project80/shared'
import type { Db } from '../db/client.js'
import {
  accounts,
  bodyEntries,
  bonusWalks,
  bossWins,
  checkIns,
  excuseReviews,
  healthDays,
  notifications,
  partnerLinks,
  performances,
  sessionLogs,
  settings,
} from '../db/schema.js'

export interface StoredBossWin {
  week: Week
  metric?: string
  date: string
}

/** Everything the game rules need for one account, read in one go. */
export interface GameRecords {
  settings: Settings & { fixedToday: string | null }
  campaign: Campaign
  logs: LoggedSession[]
  walks: BonusWalk[]
  performances: Performance[]
  bossWins: StoredBossWin[]
  body: (BodyEntry & { source: 'manual' | 'health' })[]
  checkIns: CheckIn[]
  healthDays: HealthDay[]
}

type Write = BatchItem<'sqlite'>

const excusesKey = (linkId: string, week: Week) => `excuses-to-review:${linkId}:w${week}`

const undefinedIfNull = <T>(v: T | null): T | undefined => (v === null ? undefined : v)

/**
 * Data access for game records. Every query is scoped to one account.
 * Writes are returned as batch items so a service can apply several in one atomic batch.
 */
export function gameRepository(db: Db, accountId: number, now: () => Date = () => new Date()) {
  const mine = (table: { accountId: AnySQLiteColumn }) => eq(table.accountId, accountId)

  return {
    async load(): Promise<GameRecords> {
      const [s, logs, walks, perfs, wins, body, ins, days, reviews] = await db.batch([
        db.select().from(settings).where(eq(settings.accountId, accountId)),
        db.select().from(sessionLogs).where(mine(sessionLogs)),
        db.select().from(bonusWalks).where(mine(bonusWalks)),
        db.select().from(performances).where(mine(performances)),
        db.select().from(bossWins).where(mine(bossWins)),
        db.select().from(bodyEntries).where(mine(bodyEntries)),
        db.select().from(checkIns).where(mine(checkIns)),
        db.select().from(healthDays).where(mine(healthDays)),
        db
          .select({
            sessionId: excuseReviews.sessionId,
            id: excuseReviews.id,
            decision: excuseReviews.decision,
            round: excuseReviews.round,
            dueAt: excuseReviews.dueAt,
            link: partnerLinks.status,
          })
          .from(excuseReviews)
          .innerJoin(partnerLinks, eq(excuseReviews.linkId, partnerLinks.id))
          .where(mine(excuseReviews)),
      ])
      const row = s[0]
      const at = now()
      const reviewOf = new Map(
        reviews.map((v) => [v.sessionId, excuseStatus({ ...v, partnered: v.link === 'active' }, at)]),
      )
      return {
        settings: {
          targetWeight: row?.targetWeight ?? null,
          timeZone: row?.timeZone ?? 'UTC',
          fixedToday: row?.fixedToday ?? null,
        },
        campaign: campaignFor(row?.plan ?? 'standard', row?.campaignStart ?? undefined),
        logs: logs.map((l) => ({
          id: l.sessionId,
          status: l.status,
          date: l.date,
          reason: undefinedIfNull(l.reason),
          sets: undefinedIfNull(l.sets),
          minutes: undefinedIfNull(l.minutes),
          km: undefinedIfNull(l.km),
          note: undefinedIfNull(l.note),
          details: undefinedIfNull(l.details),
          source: l.source,
          verified: l.verified,
          ...(l.status === 'missed' && { review: reviewOf.get(l.sessionId) }),
        })),
        walks: walks.map((w) => ({
          id: `walk-${w.date}`,
          date: w.date,
          minutes: w.minutes,
          source: w.source,
        })),
        performances: perfs.map((p) => ({ id: p.id, metric: p.metric, value: p.value, date: p.date })),
        bossWins: wins.map((w) => ({
          week: w.week as Week,
          metric: undefinedIfNull(w.metric),
          date: w.date,
        })),
        body: body.map((b) => ({
          id: `${b.type}-${b.date}`,
          type: b.type,
          date: b.date,
          value: b.value,
          source: b.source,
        })),
        checkIns: ins.map((c) => ({
          week: c.week as Week,
          feel: c.feel,
          result: c.result,
          submittedOn: c.submittedOn,
        })),
        healthDays: days
          .map((d) => ({ date: d.date, steps: d.steps, sleepMinutes: d.sleepMinutes }))
          .sort((a, b) => a.date.localeCompare(b.date)),
      }
    },

    /** The person who reviews this account's missed workouts. */
    async activePartner(): Promise<{ id: string; partnerId: number; name: string } | null> {
      const row = await db
        .select({ id: partnerLinks.id, partnerId: partnerLinks.partnerId, name: accounts.displayName })
        .from(partnerLinks)
        .innerJoin(accounts, eq(partnerLinks.partnerId, accounts.id))
        .where(and(eq(partnerLinks.requesterId, accountId), eq(partnerLinks.status, 'active')))
        .get()
      return row ? { ...row, name: row.name ?? 'Your partner' } : null
    },

    /** Opens a review of a missed workout. One a partner has already answered is kept as it is. */
    putReview(sessionId: string, linkId: string, dueAt: Date): Write {
      const values = { id: randomUUID(), linkId, dueAt }
      return db
        .insert(excuseReviews)
        .values({ accountId, sessionId, ...values })
        .onConflictDoUpdate({
          target: [excuseReviews.accountId, excuseReviews.sessionId],
          set: values,
          setWhere: and(isNull(excuseReviews.decision), eq(excuseReviews.round, 1)),
        })
    },

    deleteUnansweredReviews(sessionIds: string[]): Write {
      return db
        .delete(excuseReviews)
        .where(
          and(
            mine(excuseReviews),
            inArray(excuseReviews.sessionId, sessionIds),
            isNull(excuseReviews.decision),
            eq(excuseReviews.round, 1),
          ),
        )
    },

    /** Tells the partner once per check-in, however many workouts were missed. */
    notifyExcuses(link: { id: string; partnerId: number }, week: Week): Write {
      return db
        .insert(notifications)
        .values({
          id: randomUUID(),
          accountId: link.partnerId,
          actorId: accountId,
          type: 'excuses-to-review',
          key: excusesKey(link.id, week),
          linkId: link.id,
          createdAt: now(),
        })
        .onConflictDoNothing()
    },

    forgetExcuses(linkId: string, week: Week): Write {
      return db.delete(notifications).where(eq(notifications.key, excusesKey(linkId, week)))
    },

    /** Applies writes atomically: all of them or none. */
    async apply(writes: Write[]): Promise<void> {
      if (writes.length === 0) return
      const [first, ...rest] = writes
      await db.batch([first, ...rest] as [Write, ...Write[]])
    },

    putLog(log: LoggedSession): Write {
      const values = {
        accountId,
        sessionId: log.id,
        status: log.status,
        date: log.date,
        reason: log.reason ?? null,
        sets: log.sets ?? null,
        minutes: log.minutes ?? null,
        km: log.km ?? null,
        note: log.note ?? null,
        details: log.details ?? null,
        source: log.source,
        verified: log.verified,
      }
      // Logging a session again replaces it, so a session can never pay twice.
      return db
        .insert(sessionLogs)
        .values(values)
        .onConflictDoUpdate({ target: [sessionLogs.accountId, sessionLogs.sessionId], set: values })
    },

    deleteLog(sessionId: string): Write {
      return db.delete(sessionLogs).where(and(mine(sessionLogs), eq(sessionLogs.sessionId, sessionId)))
    },

    deleteMissedLogs(sessionIds: string[]): Write {
      return db
        .delete(sessionLogs)
        .where(
          and(
            mine(sessionLogs),
            eq(sessionLogs.status, 'missed'),
            inArray(sessionLogs.sessionId, sessionIds),
          ),
        )
    },

    putWalk(date: string, minutes: number, source: 'manual' | 'health' = 'manual'): Write {
      return db
        .insert(bonusWalks)
        .values({ accountId, date, minutes, source })
        .onConflictDoUpdate({ target: [bonusWalks.accountId, bonusWalks.date], set: { minutes, source } })
    },

    deleteWalk(date: string): Write {
      return db.delete(bonusWalks).where(and(mine(bonusWalks), eq(bonusWalks.date, date)))
    },

    putPerformance(p: Performance): Write {
      return db
        .insert(performances)
        .values({ accountId, ...p })
        .onConflictDoUpdate({
          target: [performances.accountId, performances.id],
          set: { metric: p.metric, value: p.value, date: p.date },
        })
    },

    deletePerformancesWithPrefix(prefix: string): Write {
      return db.delete(performances).where(and(mine(performances), like(performances.id, `${prefix}%`)))
    },

    putBossWin(week: Week, metric: string | undefined, date: string): Write {
      return db
        .insert(bossWins)
        .values({ accountId, week, metric: metric ?? null, date })
        .onConflictDoUpdate({
          target: [bossWins.accountId, bossWins.week],
          set: { metric: metric ?? null, date },
        })
    },

    deleteBossWin(week: Week): Write {
      return db.delete(bossWins).where(and(mine(bossWins), eq(bossWins.week, week)))
    },

    putBody(
      type: BodyEntry['type'],
      date: string,
      value: number,
      source: 'manual' | 'health' = 'manual',
    ): Write {
      return db
        .insert(bodyEntries)
        .values({ accountId, type, date, value, source })
        .onConflictDoUpdate({
          target: [bodyEntries.accountId, bodyEntries.type, bodyEntries.date],
          set: { value, source },
        })
    },

    /** Sets one of a day's health figures, keeping the other. */
    putHealthDay(date: string, field: 'steps' | 'sleepMinutes', value: number): Write {
      return db
        .insert(healthDays)
        .values({ accountId, date, [field]: value })
        .onConflictDoUpdate({ target: [healthDays.accountId, healthDays.date], set: { [field]: value } })
    },

    deleteBody(type: BodyEntry['type'], date: string): Write {
      return db
        .delete(bodyEntries)
        .where(and(mine(bodyEntries), eq(bodyEntries.type, type), eq(bodyEntries.date, date)))
    },

    putCheckIn(c: CheckIn): Write {
      return db.insert(checkIns).values({ accountId, ...c })
    },

    deleteCheckIn(week: Week): Write {
      return db.delete(checkIns).where(and(mine(checkIns), eq(checkIns.week, week)))
    },

    putSettings(s: Settings): Write {
      return db
        .update(settings)
        .set({ targetWeight: s.targetWeight, timeZone: s.timeZone })
        .where(eq(settings.accountId, accountId))
    },

    putPlan(plan: PlanId, campaignStart: string | null): Write {
      return db.update(settings).set({ plan, campaignStart }).where(mine(settings))
    },

    /** Removes the reviews of this account's missed workouts, and what told the partner about them. */
    clearReviews(): Write[] {
      return [
        db.delete(excuseReviews).where(mine(excuseReviews)),
        db
          .delete(notifications)
          .where(and(eq(notifications.actorId, accountId), like(notifications.key, 'excuses-to-review:%'))),
      ]
    },

    /** Removes every game record of the account, keeping the account and its settings row. */
    clearAll(): Write[] {
      return [
        db.delete(sessionLogs).where(mine(sessionLogs)),
        db.delete(bonusWalks).where(mine(bonusWalks)),
        db.delete(performances).where(mine(performances)),
        db.delete(bossWins).where(mine(bossWins)),
        db.delete(bodyEntries).where(mine(bodyEntries)),
        db.delete(checkIns).where(mine(checkIns)),
        db.delete(healthDays).where(mine(healthDays)),
      ]
    },
  }
}

export type GameRepository = ReturnType<typeof gameRepository>
