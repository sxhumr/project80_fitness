import { and, eq, isNotNull, ne } from 'drizzle-orm'
import type { Week } from '@project80/shared'
import type { Db } from '../db/client.js'
import { accounts, bonusWalks, bossWins, performances, sessionLogs } from '../db/schema.js'
import type { XpRecords } from '../services/views.js'

export interface RankedPlayer {
  displayName: string
  records: XpRecords
}

/**
 * The one place that reads across accounts. It only sees people who chose to appear, never the demo, and
 * selects only the columns the XP rules need: no usernames, notes, weight or waist.
 */
export function leaderboardRepository(db: Db) {
  const visible = and(
    eq(accounts.showOnLeaderboard, true),
    isNotNull(accounts.displayName),
    ne(accounts.role, 'demo'),
  )

  return {
    async visiblePlayers(): Promise<RankedPlayer[]> {
      const [people, logs, walks, perfs, wins] = await db.batch([
        db.select({ id: accounts.id, displayName: accounts.displayName }).from(accounts).where(visible),
        db
          .select({
            accountId: sessionLogs.accountId,
            id: sessionLogs.sessionId,
            status: sessionLogs.status,
            date: sessionLogs.date,
            reason: sessionLogs.reason,
            sets: sessionLogs.sets,
            details: sessionLogs.details,
            source: sessionLogs.source,
            verified: sessionLogs.verified,
          })
          .from(sessionLogs)
          .innerJoin(accounts, eq(sessionLogs.accountId, accounts.id))
          .where(visible),
        db
          .select({
            accountId: bonusWalks.accountId,
            date: bonusWalks.date,
            minutes: bonusWalks.minutes,
            source: bonusWalks.source,
          })
          .from(bonusWalks)
          .innerJoin(accounts, eq(bonusWalks.accountId, accounts.id))
          .where(visible),
        db
          .select({
            accountId: performances.accountId,
            id: performances.id,
            metric: performances.metric,
            value: performances.value,
            date: performances.date,
          })
          .from(performances)
          .innerJoin(accounts, eq(performances.accountId, accounts.id))
          .where(visible),
        db
          .select({
            accountId: bossWins.accountId,
            week: bossWins.week,
            metric: bossWins.metric,
            date: bossWins.date,
          })
          .from(bossWins)
          .innerJoin(accounts, eq(bossWins.accountId, accounts.id))
          .where(visible),
      ])

      const players = new Map<number, RankedPlayer>()
      for (const { id, displayName } of people) {
        if (displayName !== null)
          players.set(id, { displayName, records: { logs: [], walks: [], performances: [], bossWins: [] } })
      }
      for (const { accountId, reason, sets, details, ...log } of logs)
        players.get(accountId)?.records.logs.push({
          ...log,
          reason: reason ?? undefined,
          sets: sets ?? undefined,
          details: details ?? undefined,
        })
      for (const { accountId, ...walk } of walks)
        players.get(accountId)?.records.walks.push({ id: `walk-${walk.date}`, ...walk })
      for (const { accountId, ...p } of perfs) players.get(accountId)?.records.performances.push(p)
      for (const { accountId, week, metric, date } of wins)
        players
          .get(accountId)
          ?.records.bossWins.push({ week: week as Week, metric: metric ?? undefined, date })
      return [...players.values()]
    },
  }
}

export type LeaderboardRepository = ReturnType<typeof leaderboardRepository>
