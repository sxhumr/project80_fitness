/**
 * Game use cases: each one loads the account's records, checks the request against the game rules,
 * writes atomically, and returns what the screen needs. The rules themselves come from shared.
 */
import {
  BOSSES,
  BOSS_SAFETY,
  CHECK_IN_RESULT_TEXT,
  END,
  EXERCISES,
  METRIC,
  PLANK_EXERCISE,
  START,
  checkInResult,
  judgeBoss,
  localNow,
  potTotal,
  sessionById,
  unfinishedSessions,
  weekOf,
  type Backup,
  type BaselineRequest,
  type BodyEntry,
  type BossAttempt,
  type BossDetail,
  type BossResult,
  type CheckInRequest,
  type CheckInResponse,
  type DateStr,
  type LogSessionRequest,
  type LoggedSession,
  type RestoreResult,
  type Settings,
  type Week,
  type XpChange,
} from '@project80/shared'
import { badRequest, conflict, notFound } from '../http/errors.js'
import type { GameRecords, GameRepository } from '../repositories/game.js'
import {
  BASELINE_PREFIX,
  allPerformances,
  allowedDates,
  badgeList,
  checkInPreview,
  gameState,
  progress,
  readBaseline,
  sessionDetail,
  xpChange,
  type Now,
} from './views.js'

export function gameService(repo: GameRepository, clock: () => Date) {
  const nowFor = (r: GameRecords): Now =>
    r.settings.fixedToday ? { date: r.settings.fixedToday, hour: 20 } : localNow(r.settings.timeZone, clock())

  /** Applies writes, then reports the XP difference they made. */
  async function commit(
    before: GameRecords,
    writes: Parameters<GameRepository['apply']>[0],
  ): Promise<XpChange> {
    await repo.apply(writes)
    return xpChange(before, await repo.load())
  }

  function assertInWeek(date: DateStr, week: Week, now: Now) {
    const range = allowedDates(week, now.date)
    if (!range) throw conflict('That week has not started yet')
    if (date < range.min || date > range.max)
      throw badRequest(`Pick a date from ${range.min} to ${range.max}: any day of that week, up to today`)
  }

  function assertCampaignDate(date: DateStr, now: Now) {
    if (date < START || date > END) throw badRequest(`Pick a date in the campaign, ${START} to ${END}`)
    if (date > now.date) throw badRequest('That date is in the future')
  }

  function findSession(id: string) {
    const s = sessionById(id)
    if (!s) throw notFound('No such session')
    return s
  }

  return {
    async state() {
      const r = await repo.load()
      return gameState(r, nowFor(r))
    },

    async session(id: string) {
      const r = await repo.load()
      return sessionDetail(findSession(id), r, nowFor(r))
    },

    async logSession(id: string, input: LogSessionRequest): Promise<XpChange> {
      const s = findSession(id)
      const r = await repo.load()
      assertInWeek(input.date, s.week, nowFor(r))

      if (input.sets?.length) {
        if (s.kind !== 'strengthA' && s.kind !== 'strengthB')
          throw badRequest('Only strength sessions have sets')
        const allowed: readonly string[] = EXERCISES[s.kind]
        const unknown = input.sets.find((set) => !allowed.includes(set.exercise))
        if (unknown) throw badRequest(`${unknown.exercise} is not part of this session`)
      }
      const log: LoggedSession = {
        id,
        status: 'done',
        date: input.date,
        sets: input.sets?.map((set) => (set.exercise === PLANK_EXERCISE ? { ...set, kg: 0 } : set)),
        minutes: input.minutes,
        km: input.km,
        note: input.note?.trim() || undefined,
        details: input.details,
        source: 'manual',
        verified: false,
      }
      return commit(r, [repo.putLog(log)])
    },

    async undoLog(id: string): Promise<XpChange> {
      findSession(id)
      const r = await repo.load()
      const log = r.logs.find((l) => l.id === id)
      if (!log) throw notFound('That session has not been logged')
      if (log.status !== 'done')
        throw conflict('Missed sessions are set by the check-in. Undo the check-in instead.')
      return commit(r, [repo.deleteLog(id)])
    },

    async saveBaseline(input: BaselineRequest): Promise<XpChange> {
      const r = await repo.load()
      assertCampaignDate(input.date, nowFor(r))
      const old = readBaseline(r)
      return commit(r, [
        ...(old && old.date !== input.date
          ? [repo.deleteBody('weight', old.date), repo.deleteBody('waist', old.date)]
          : []),
        repo.putBody('weight', input.date, input.weight),
        repo.putBody('waist', input.date, input.waist),
        repo.putPerformance({
          id: `${BASELINE_PREFIX}${METRIC.plank}`,
          metric: METRIC.plank,
          value: input.plank,
          date: input.date,
        }),
        repo.putPerformance({
          id: `${BASELINE_PREFIX}${METRIC.pushUps}`,
          metric: METRIC.pushUps,
          value: input.pushUps,
          date: input.date,
        }),
      ])
    },

    async putBody(type: BodyEntry['type'], date: DateStr, value: number): Promise<XpChange> {
      const r = await repo.load()
      assertCampaignDate(date, nowFor(r))
      return commit(r, [repo.putBody(type, date, value)])
    },

    async deleteBody(type: BodyEntry['type'], date: DateStr): Promise<XpChange> {
      const r = await repo.load()
      if (!r.body.some((b) => b.type === type && b.date === date)) throw notFound('No entry on that day')
      if (readBaseline(r)?.date === date)
        throw conflict('That entry is part of your baseline. Change the baseline instead.')
      return commit(r, [repo.deleteBody(type, date)])
    },

    async putWalk(date: DateStr, minutes: number): Promise<XpChange> {
      const r = await repo.load()
      assertCampaignDate(date, nowFor(r))
      return commit(r, [repo.putWalk(date, minutes)])
    },

    async deleteWalk(date: DateStr): Promise<XpChange> {
      const r = await repo.load()
      if (!r.walks.some((w) => w.date === date)) throw notFound('No walk on that day')
      return commit(r, [repo.deleteWalk(date)])
    },

    async boss(week: Week): Promise<BossDetail> {
      const r = await repo.load()
      const boss = BOSSES[week]
      const now = nowFor(r)
      const metric = boss.metric
      const best = metric
        ? allPerformances(r)
            .filter((p) => p.metric === metric)
            .reduce<number | null>((m, p) => (m === null || p.value > m ? p.value : m), null)
        : null
      const range = allowedDates(week, now.date)
      return {
        boss,
        safety: BOSS_SAFETY,
        won: r.bossWins.some((b) => b.week === week),
        record: metric === METRIC.plank || metric === METRIC.longestJog ? best : null,
        available: range !== null,
        allowedDates: range,
      }
    },

    async fightBoss(week: Week, date: DateStr, attempt: BossAttempt): Promise<BossResult> {
      const r = await repo.load()
      assertInWeek(date, week, nowFor(r))
      if (r.bossWins.some((b) => b.week === week)) throw conflict('This boss is already defeated')
      // The attempt is judged against results from before it, so it cannot beat itself.
      const prefix = `boss-w${week}:`
      const verdict = judgeBoss(week, attempt, {
        performances: allPerformances(r).filter((p) => !p.id.startsWith(prefix)),
        logs: r.logs,
        baseline: readBaseline(r),
      })
      const writes = [
        repo.deletePerformancesWithPrefix(prefix),
        ...verdict.performances.map((p) => repo.putPerformance({ id: `${prefix}${p.metric}`, ...p, date })),
      ]
      if (attempt.type === 'final') {
        writes.push(repo.putBody('weight', date, attempt.weight), repo.putBody('waist', date, attempt.waist))
      }
      if (verdict.won) writes.push(repo.putBossWin(week, BOSSES[week].metric, date))
      const xp = await commit(r, writes)
      return { won: verdict.won, message: verdict.message, xp }
    },

    async undoBoss(week: Week): Promise<XpChange> {
      const r = await repo.load()
      const prefix = `boss-w${week}:`
      if (!r.bossWins.some((b) => b.week === week) && !r.performances.some((p) => p.id.startsWith(prefix)))
        throw notFound('No boss attempt to undo')
      return commit(r, [repo.deleteBossWin(week), repo.deletePerformancesWithPrefix(prefix)])
    },

    async checkIn(week: Week) {
      const r = await repo.load()
      return checkInPreview(week, r, nowFor(r))
    },

    async submitCheckIn(week: Week, input: CheckInRequest): Promise<CheckInResponse> {
      const r = await repo.load()
      const now = nowFor(r)
      const preview = checkInPreview(week, r, now)
      if (preview.submitted) throw conflict('This week has already been checked in')
      if (!preview.open) throw conflict(`The check-in opens on the evening of ${preview.opensOn}`)

      const unfinished = unfinishedSessions(week, r.logs)
      const missing = unfinished.filter((s) => !input.reasons[s.id])
      if (missing.length) throw badRequest(`Say what stopped: ${missing.map((s) => s.id).join(', ')}`)
      const extra = Object.keys(input.reasons).filter((id) => !unfinished.some((s) => s.id === id))
      if (extra.length) throw badRequest(`Not unfinished this week: ${extra.join(', ')}`)

      const missed: LoggedSession[] = unfinished.map((s) => ({
        id: s.id,
        status: 'missed',
        date: s.date,
        reason: input.reasons[s.id],
        source: 'manual',
        verified: false,
      }))
      const logs = [...r.logs, ...missed]
      const result = checkInResult(week, logs, input.feel)
      const xp = await commit(r, [
        ...missed.map((l) => repo.putLog(l)),
        repo.putCheckIn({ week, feel: input.feel, result, submittedOn: now.date }),
      ])
      return { result, ...CHECK_IN_RESULT_TEXT[result], pot: potTotal(logs), xp }
    },

    async undoCheckIn(week: Week): Promise<XpChange> {
      const r = await repo.load()
      if (!r.checkIns.some((c) => c.week === week)) throw notFound('That week has no check-in')
      if (r.checkIns.some((c) => c.week > week)) throw conflict('Undo the later check-ins first')
      const ids = r.logs.filter((l) => l.status === 'missed' && weekOf(l.date) === week).map((l) => l.id)
      return commit(r, [...(ids.length ? [repo.deleteMissedLogs(ids)] : []), repo.deleteCheckIn(week)])
    },

    async progress() {
      return progress(await repo.load())
    },

    async badges() {
      return { badges: badgeList(await repo.load()) }
    },

    async settings(): Promise<Settings> {
      const { targetWeight, timeZone } = (await repo.load()).settings
      return { targetWeight, timeZone }
    },

    async saveSettings(input: Settings): Promise<Settings> {
      await repo.apply([repo.putSettings(input)])
      return input
    },

    async backup(): Promise<Backup> {
      const r = await repo.load()
      return {
        app: 'project80',
        version: 1,
        exportedAt: clock().toISOString(),
        data: {
          settings: { targetWeight: r.settings.targetWeight, timeZone: r.settings.timeZone },
          logs: r.logs,
          walks: r.walks,
          performances: r.performances,
          bossWins: r.bossWins,
          body: r.body,
          checkIns: r.checkIns,
        },
      }
    },

    /** Replaces every record of the account with the backup's, in one atomic batch. */
    async restore(backup: Backup): Promise<RestoreResult> {
      const d = backup.data
      const unknown = d.logs.find((l) => !sessionById(l.id))
      if (unknown) throw badRequest(`Unknown session in backup: ${unknown.id}`)
      await repo.apply([
        ...repo.clearAll(),
        repo.putSettings(d.settings),
        ...d.logs.map((l) => repo.putLog(l)),
        ...d.walks.map((w) => repo.putWalk(w.date, w.minutes)),
        ...d.performances.map((p) => repo.putPerformance(p)),
        ...d.bossWins.map((b) => repo.putBossWin(b.week, b.metric, b.date)),
        ...d.body.map((b) => repo.putBody(b.type, b.date, b.value)),
        ...d.checkIns.map((c) => repo.putCheckIn(c)),
      ])
      return {
        restored: {
          settings: 1,
          logs: d.logs.length,
          walks: d.walks.length,
          performances: d.performances.length,
          bossWins: d.bossWins.length,
          body: d.body.length,
          checkIns: d.checkIns.length,
        },
      }
    },
  }
}

export type GameService = ReturnType<typeof gameService>
