import { rankFor, type LeaderboardRow } from '@project80/shared'
import { DEMO_DISPLAY_NAME, DEMO_RIVALS } from '../demo/leaderboard.js'
import type { GameRepository } from '../repositories/game.js'
import type { LeaderboardRepository } from '../repositories/leaderboard.js'
import type { SessionAccount } from './auth.js'
import { eventsOf, sumXp } from './views.js'

const row = (name: string, xp: number): LeaderboardRow => ({ name, status: rankFor(xp).rank.name, xp })

/** Highest XP first. Equal XP is ordered by name, so tied rows keep their places between refreshes. */
const ranked = (rows: LeaderboardRow[]) =>
  rows.sort((a, b) => b.xp - a.xp || a.name.localeCompare(b.name, 'en'))

export function leaderboardService(
  repo: LeaderboardRepository,
  gameFor: (accountId: number) => GameRepository,
) {
  return {
    async rows(viewer: Pick<SessionAccount, 'id' | 'role'>): Promise<LeaderboardRow[]> {
      if (viewer.role === 'demo') {
        const own = sumXp(eventsOf(await gameFor(viewer.id).load()))
        return ranked([row(DEMO_DISPLAY_NAME, own), ...DEMO_RIVALS.map((r) => row(r.name, r.xp))])
      }
      const players = await repo.visiblePlayers()
      return ranked(players.map((p) => row(p.displayName, sumXp(eventsOf(p.records)))))
    },
  }
}

export type LeaderboardService = ReturnType<typeof leaderboardService>
