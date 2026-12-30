/**
 * Game use cases: each one loads the account's records, checks the request against the game rules,
 * writes atomically, and returns what the screen needs. The rules themselves come from shared.
 */
import {
  BOSS_SAFETY,
  CHECK_IN_RESULT_TEXT,
  EXERCISES,
  METRIC,
  PLANK_EXERCISE,
  REVIEW_DAYS,
  bossFor,
  buildImportPlan,
  campaignFor,
  checkInResult,
  isSameTarget,
  levelForWeek,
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
  type Campaign,
  type CheckInRequest,
  type CheckInResponse,
  type DateStr,
  type HealthEntry,
  type ImportApplyRequest,
  type ImportContext,
  type ImportPreview,
  type ImportRequest,
  type ImportResult,
  type LogSessionRequest,
  type LoggedSession,
  type PlanId,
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
  isAnswered,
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

  function assertInWeek(date: DateStr, week: Week, now: Now, campaign: Campaign) {
    const range = allowedDates(week, now.date, campaign)
    if (!range) throw conflict('That week has not started yet')
    if (date < range.min || date > range.max)
      throw badRequest(`Pick a date from ${range.min} to ${range.max}: any day of that week, up to today`)
  }

  function assertCampaignDate(date: DateStr, now: Now, { start, end }: Campaign) {
    if (date < start || date > end) throw badRequest(`Pick a date in the campaign, ${start} to ${end}`)
    if (date > now.date) throw badRequest('That date is in the future')
  }

  function importContext(r: GameRecords): ImportContext {
    return {
      today: nowFor(r).date,
      logs: r.logs,
      walks: r.walks,
      body: r.body,
      healthDays: r.healthDays,
      levelForWeek: (week) => levelForWeek(week, r.checkIns),
      campaign: r.campaign,
    }
  }

  function findSession(id: string, campaign: Campaign) {
    const s = sessionById(id, campaign)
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
      return sessionDetail(findSession(id, r.campaign), r, nowFor(r))
    },

    async logSession(id: string, input: LogSessionRequest): Promise<XpChange> {
      const r = await repo.load()
      const s = findSession(id, r.campaign)
      assertInWeek(input.date, s.week, nowFor(r), r.campaign)

      if (input.sets?.length) {
        if (s.kind !== 'strengthA' && s.kind !== 'strengthB')
          throw badRequest('Only strength sessions have sets')
        const allowed: readonly string[] = EXERCISES[s.kind]
        const unknown = input.sets.find((set) => !allowed.includes(set.exercise))
        if (unknown) throw badRequest(`${unknown.exercise} is not part of this session`)
      }
      if (r.logs.find((l) => l.id === id)?.review)
        throw conflict('Your partner reviews this one. Undo the check-in to log it.')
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
      const r = await repo.load()
      findSession(id, r.campaign)
      const log = r.logs.find((l) => l.id === id)
      if (!log) throw notFound('That session has not been logged')
      if (log.status !== 'done')
        throw conflict('Missed sessions are set by the check-in. Undo the check-in instead.')
      return commit(r, [repo.deleteLog(id)])
    },

    async saveBaseline(input: BaselineRequest): Promise<XpChange> {
      const r = await repo.load()
      assertCampaignDate(input.date, nowFor(r), r.campaign)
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
      assertCampaignDate(date, nowFor(r), r.campaign)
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
      assertCampaignDate(date, nowFor(r), r.campaign)
      return commit(r, [repo.putWalk(date, minutes)])
    },

    async deleteWalk(date: DateStr): Promise<XpChange> {
      const r = await repo.load()
      if (!r.walks.some((w) => w.date === date)) throw notFound('No walk on that day')
      return commit(r, [repo.deleteWalk(date)])
    },

    async boss(week: Week): Promise<BossDetail> {
      const r = await repo.load()
      const boss = bossFor(week, r.campaign.plan)
      const now = nowFor(r)
      const metric = boss.metric
      const best = metric
        ? allPerformances(r)
            .filter((p) => p.metric === metric)
            .reduce<number | null>((m, p) => (m === null || p.value > m ? p.value : m), null)
        : null
      const range = allowedDates(week, now.date, r.campaign)
      return {
        boss,
        safety: BOSS_SAFETY,
        won: r.bossWins.some((b) => b.week === week),
        record: ['plank', 'jog', 'hold'].includes(boss.input) ? best : null,
        available: range !== null,
        allowedDates: range,
      }
    },

    async fightBoss(week: Week, date: DateStr, attempt: BossAttempt): Promise<BossResult> {
      const r = await repo.load()
      assertInWeek(date, week, nowFor(r), r.campaign)
      if (r.bossWins.some((b) => b.week === week)) throw conflict('This boss is already defeated')
      // The attempt is judged against results from before it, so it cannot beat itself.
      const prefix = `boss-w${week}:`
      const verdict = judgeBoss(week, attempt, {
        performances: allPerformances(r).filter((p) => !p.id.startsWith(prefix)),
        logs: r.logs,
        baseline: readBaseline(r),
        plan: r.campaign.plan,
      })
      const writes = [
        repo.deletePerformancesWithPrefix(prefix),
        ...verdict.performances.map((p) => repo.putPerformance({ id: `${prefix}${p.metric}`, ...p, date })),
      ]
      if (attempt.type === 'final') {
        writes.push(repo.putBody('weight', date, attempt.weight), repo.putBody('waist', date, attempt.waist))
      }
      if (verdict.won) writes.push(repo.putBossWin(week, bossFor(week, r.campaign.plan).metric, date))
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
      const partner = await repo.activePartner()
      return checkInPreview(week, r, nowFor(r), partner && { id: partner.id, name: partner.name })
    },

    async submitCheckIn(week: Week, input: CheckInRequest): Promise<CheckInResponse> {
      const r = await repo.load()
      const now = nowFor(r)
      const preview = checkInPreview(week, r, now, null)
      if (preview.submitted) throw conflict('This week has already been checked in')
      if (!preview.open) throw conflict(`The check-in opens on the evening of ${preview.opensOn}`)

      const unfinished = unfinishedSessions(week, r.logs, r.campaign)
      const missing = unfinished.filter((s) => !input.reasons[s.id])
      if (missing.length) throw badRequest(`Say what stopped: ${missing.map((s) => s.id).join(', ')}`)
      const extra = Object.keys(input.reasons).filter((id) => !unfinished.some((s) => s.id === id))
      if (extra.length) throw badRequest(`Not unfinished this week: ${extra.join(', ')}`)

      const extraNotes = Object.keys(input.notes ?? {}).filter((id) => !unfinished.some((s) => s.id === id))
      if (extraNotes.length) throw badRequest(`Not unfinished this week: ${extraNotes.join(', ')}`)
      const partner = await repo.activePartner()
      if ((input.partnerId ?? null) !== (partner?.id ?? null))
        throw conflict('Your accountability partner has changed. Reload the page before you submit.')

      const missed: LoggedSession[] = unfinished.map((s) => ({
        id: s.id,
        status: 'missed',
        date: s.date,
        reason: input.reasons[s.id],
        note: input.notes?.[s.id]?.trim() || undefined,
        source: 'manual',
        verified: false,
      }))
      const logs = [...r.logs, ...missed]
      const result = checkInResult(week, logs, input.feel, r.campaign)
      const dueAt = new Date(clock().getTime() + REVIEW_DAYS * 86_400_000)
      await repo.apply([
        ...missed.map((l) => repo.putLog(l)),
        repo.putCheckIn({ week, feel: input.feel, result, submittedOn: now.date }),
        ...(partner && missed.length
          ? [...missed.map((l) => repo.putReview(l.id, partner.id, dueAt)), repo.notifyExcuses(partner, week)]
          : []),
      ])
      const after = await repo.load()
      return {
        result,
        ...CHECK_IN_RESULT_TEXT[result],
        pot: potTotal(after.logs),
        xp: xpChange(r, after),
      }
    },

    async undoCheckIn(week: Week): Promise<XpChange> {
      const r = await repo.load()
      if (!r.checkIns.some((c) => c.week === week)) throw notFound('That week has no check-in')
      if (r.checkIns.some((c) => c.week > week)) throw conflict('Undo the later check-ins first')
      const missed = r.logs.filter((l) => l.status === 'missed' && weekOf(l.date, r.campaign) === week)
      if (missed.some(isAnswered))
        throw conflict('Your partner has already answered, so this check-in can no longer be undone')
      const ids = missed.map((l) => l.id)
      const partner = await repo.activePartner()
      return commit(r, [
        ...(ids.length ? [repo.deleteMissedLogs(ids), repo.deleteUnansweredReviews(ids)] : []),
        ...(partner ? [repo.forgetExcuses(partner.id, week)] : []),
        repo.deleteCheckIn(week),
      ])
    },

    /** What an import would do, item by item. Nothing is written. */
    async importPreview(req: ImportRequest): Promise<ImportPreview> {
      const r = await repo.load()
      return { provider: req.provider, items: buildImportPlan(req.entries, importContext(r)) }
    },

    /**
     * Applies the ticked items. The plan is built again here from the entries and the current data, so the
     * browser cannot skip a rule: conflicts need overwrite, choices must be one of the offered options, and
     * each session or day is filled once.
     */
    async importApply(req: ImportApplyRequest): Promise<ImportResult> {
      const r = await repo.load()
      const plan = buildImportPlan(req.entries, importContext(r))
      const entries = new Map<string, HealthEntry>(req.entries.map((e) => [e.id, e]))
      const writes: Parameters<GameRepository['apply']>[0] = []
      const refused: ImportResult['refused'] = []
      const filled = new Set<string>()

      for (const decision of req.decisions) {
        const item = plan.find((i) => i.id === decision.id)
        const entry = entries.get(decision.id)
        if (!item || !entry) {
          refused.push({ id: decision.id, reason: 'Not part of this import' })
          continue
        }
        if (item.status === 'skipped' || item.status === 'already') {
          refused.push({ id: item.id, reason: item.note })
          continue
        }
        if (item.status === 'conflict' && !decision.overwrite) {
          refused.push({
            id: item.id,
            reason: 'It would replace an entry made by hand. Confirm to replace it.',
          })
          continue
        }
        const target = decision.target ?? item.target
        if (!target || !item.options.some((o) => isSameTarget(o, target))) {
          refused.push({ id: item.id, reason: 'That choice is not one of the options for this item' })
          continue
        }
        const key = JSON.stringify(target)
        if (filled.has(key)) {
          refused.push({ id: item.id, reason: 'Another item in this import already fills that' })
          continue
        }
        filled.add(key)

        if (target.type === 'session' && entry.kind === 'workout') {
          const session = sessionById(target.sessionId, r.campaign)
          writes.push(
            repo.putLog({
              id: target.sessionId,
              status: 'done',
              date: entry.date,
              minutes: Math.round(entry.minutes),
              km: entry.km ?? undefined,
              source: 'health',
              verified: false,
              details: {
                healthId: entry.id,
                ...(session?.kind === 'adventure'
                  ? { activity: entry.activity === 'cycling' ? 'Ride' : 'Hike' }
                  : {}),
              },
            }),
          )
        } else if (target.type === 'walk' && entry.kind === 'workout') {
          writes.push(repo.putWalk(target.date, Math.round(entry.minutes), 'health'))
        } else if (target.type === 'weight' && entry.kind === 'weight') {
          writes.push(repo.putBody('weight', target.date, entry.kg, 'health'))
        } else if (target.type === 'waist' && entry.kind === 'waist') {
          writes.push(repo.putBody('waist', target.date, entry.cm, 'health'))
        } else if (target.type === 'steps' && entry.kind === 'steps') {
          writes.push(repo.putHealthDay(target.date, 'steps', entry.steps))
        } else if (target.type === 'sleep' && entry.kind === 'sleep') {
          writes.push(repo.putHealthDay(target.date, 'sleepMinutes', Math.round(entry.minutes)))
        } else {
          refused.push({ id: item.id, reason: 'That entry cannot fill that' })
          filled.delete(key)
        }
      }
      const xp = await commit(r, writes)
      return { applied: writes.length, refused, xp }
    },

    /**
     * Puts the account on a plan and starts its 40 days again. The old records are removed, because they
     * belong to sessions of the old campaign. Settings and the partner stay.
     */
    async startPlan(plan: PlanId, start: DateStr): Promise<void> {
      await repo.apply([
        ...repo.clearAll(),
        ...repo.clearReviews(),
        repo.putPlan(plan, plan === 'standard' ? null : campaignFor(plan, start).start),
      ])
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
          // A partner's review belongs to the partnership, not to this person's own records.
          logs: r.logs.map(({ review: _review, ...log }) => log),
          walks: r.walks,
          performances: r.performances,
          bossWins: r.bossWins,
          body: r.body,
          checkIns: r.checkIns,
          healthDays: r.healthDays,
        },
      }
    },

    /** Replaces every record of the account with the backup's, in one atomic batch. */
    async restore(backup: Backup): Promise<RestoreResult> {
      const d = backup.data
      const { campaign } = await repo.load()
      const unknown = d.logs.find((l) => !sessionById(l.id, campaign))
      if (unknown) throw badRequest(`Unknown session in backup: ${unknown.id}`)
      await repo.apply([
        ...repo.clearAll(),
        repo.putSettings(d.settings),
        ...d.logs.map((l) => repo.putLog(l)),
        ...d.walks.map((w) => repo.putWalk(w.date, w.minutes)),
        ...d.performances.map((p) => repo.putPerformance(p)),
        ...d.bossWins.map((b) => repo.putBossWin(b.week, b.metric, b.date)),
        ...d.body.map((b) => repo.putBody(b.type, b.date, b.value, b.source ?? 'manual')),
        ...d.checkIns.map((c) => repo.putCheckIn(c)),
        ...(d.healthDays ?? []).flatMap((h) => [
          ...(h.steps === null ? [] : [repo.putHealthDay(h.date, 'steps', h.steps)]),
          ...(h.sleepMinutes === null ? [] : [repo.putHealthDay(h.date, 'sleepMinutes', h.sleepMinutes)]),
        ]),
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
          healthDays: d.healthDays?.length ?? 0,
        },
      }
    },
  }
}

export type GameService = ReturnType<typeof gameService>
