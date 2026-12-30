/**
 * Pure read models: they turn one account's stored records into what the screens show.
 * No database and no HTTP here, so every rule is easy to test. The game rules themselves live in shared.
 */
import {
  EXERCISES,
  KIND_LABEL,
  METRIC,
  METRIC_LABEL,
  PLANK_EXERCISE,
  SESSION_XP,
  WEEKS,
  addDays,
  adjustmentFor,
  badges,
  bossFor,
  checkInOpensOn,
  dayNumber,
  forecastEnd,
  isCheckInOpen,
  isWalk,
  isYoga,
  levelForWeek,
  losingTooFast,
  performancesFromLogs,
  planItems,
  planSummary,
  potTotal,
  rankFor,
  roundsFor,
  runSegments,
  describeRun,
  strengthScore,
  unfinishedSessions,
  volumeFor,
  walkSegments,
  weekInfo,
  weekOf,
  weekRange,
  weekdayOf,
  weeklyAverages,
  weightAdvice,
  xpEvents,
  type Baseline,
  type Campaign,
  type CheckInPreview,
  type DateStr,
  type DayCell,
  type GameState,
  type Level,
  type LoggedSession,
  type PartnerLink,
  type Performance,
  type ProgressData,
  type RankInfo,
  type RecordRow,
  type ScheduledSession,
  type SessionDetail,
  type SessionSummary,
  type TodayReminder,
  type Week,
  type WeekSummary,
  type XpChange,
  type XpEvent,
} from '@project80/shared'
import type { GameRecords } from '../repositories/game.js'

export interface Now {
  date: DateStr
  hour: number
}

export const BASELINE_PREFIX = 'baseline:'

/** The parts of an account's records that decide its XP. */
export type XpRecords = Pick<GameRecords, 'campaign' | 'logs' | 'walks' | 'performances' | 'bossWins'>

export function allPerformances(r: Pick<XpRecords, 'logs' | 'performances'>): Performance[] {
  return [...r.performances, ...performancesFromLogs(r.logs)]
}

export function eventsOf(r: XpRecords): XpEvent[] {
  return xpEvents(
    { logs: r.logs, walks: r.walks, performances: allPerformances(r), bossWins: r.bossWins },
    r.campaign,
  )
}

export const sumXp = (events: XpEvent[]) => events.reduce((s, e) => s + e.xp, 0)

export function rankInfo(xp: number): RankInfo {
  const { rank, next, toNext } = rankFor(xp)
  const span = next ? next.xp - rank.xp : 1
  return {
    name: rank.name,
    xp,
    next: next ? { name: next.name, xp: next.xp } : null,
    toNext,
    progress: next ? Math.min(1, (xp - rank.xp) / span) : 1,
  }
}

/** What changed in XP between two versions of the records. Drives the "XP earned" screen. */
export function xpChange(before: GameRecords, after: GameRecords): XpChange {
  const a = eventsOf(before)
  const b = eventsOf(after)
  const aIds = new Map(a.map((e) => [e.id, e]))
  const bIds = new Map(b.map((e) => [e.id, e]))
  const xpBefore = sumXp(a)
  const xpAfter = sumXp(b)
  const rankBefore = rankFor(xpBefore).rank
  const rankAfter = rankFor(xpAfter).rank
  return {
    before: xpBefore,
    after: xpAfter,
    gained: b.filter((e) => !aIds.has(e.id)),
    lost: a.filter((e) => !bIds.has(e.id)),
    rankBefore: rankBefore.name,
    rankAfter: rankAfter.name,
    rankUp: rankAfter.xp > rankBefore.xp,
  }
}

/** The week used for "current" rules: week 1 before the campaign starts and week 6 after it ends. */
export function effectiveWeek(today: DateStr, campaign: Campaign): Week {
  return weekOf(today, campaign) ?? (today < campaign.start ? 1 : 6)
}

export function levelFor(r: GameRecords, week: Week): Level {
  return levelForWeek(week, r.checkIns)
}

export function summarize(s: ScheduledSession, r: GameRecords, today: DateStr): SessionSummary {
  const log = r.logs.find((l) => l.id === s.id) ?? null
  const started = weekRange(s.week, r.campaign).start <= today
  return {
    ...s,
    title: KIND_LABEL[s.kind],
    xp: SESSION_XP[s.kind],
    state: log ? log.status : started ? 'open' : 'upcoming',
    log,
  }
}

/** The days a session may be logged on: any day of its own week, but never in the future. */
export function allowedDates(
  week: Week,
  today: DateStr,
  campaign: Campaign,
): { min: DateStr; max: DateStr } | null {
  const { start, end } = weekRange(week, campaign)
  if (start > today) return null
  return { min: start, max: end < today ? end : today }
}

export function readBaseline(r: GameRecords): (Baseline & { date: DateStr }) | null {
  const plank = r.performances.find((p) => p.id === `${BASELINE_PREFIX}${METRIC.plank}`)
  const pushUps = r.performances.find((p) => p.id === `${BASELINE_PREFIX}${METRIC.pushUps}`)
  if (!plank || !pushUps) return null
  const weight = r.body.find((b) => b.type === 'weight' && b.date === plank.date)
  const waist = r.body.find((b) => b.type === 'waist' && b.date === plank.date)
  if (!weight || !waist) return null
  return {
    date: plank.date,
    weight: weight.value,
    waist: waist.value,
    plank: plank.value,
    pushUps: pushUps.value,
  }
}

function weekSummary(week: Week, r: GameRecords, now: Now): WeekSummary {
  const { start, end } = weekRange(week, r.campaign)
  const sessions = r.campaign.schedule.filter((s) => s.week === week).map((s) => summarize(s, r, now.date))
  const checkIn = r.checkIns.find((c) => c.week === week) ?? null
  return {
    week,
    ...weekInfo(week, r.campaign.plan),
    start,
    end,
    level: levelFor(r, week),
    status: end < now.date ? 'done' : start <= now.date ? 'current' : 'ahead',
    sessions,
    doneCount: sessions.filter((s) => s.state === 'done').length,
    checkIn,
    checkInOpen: !checkIn && isCheckInOpen(week, now, r.campaign),
    boss: { ...bossFor(week, r.campaign.plan), won: r.bossWins.some((b) => b.week === week) },
  }
}

/** Today's quick reminder: what today is, what it involves, and what comes next. */
function reminder(r: GameRecords, today: DateStr, summaries: SessionSummary[]): TodayReminder {
  const planFor = (s: SessionSummary) => {
    const level = levelFor(r, s.week)
    const volume = volumeFor(level, s.week, r.logs, r.campaign)
    return { summary: planSummary(s.kind, level, volume), items: planItems(s.kind, level, volume) }
  }
  const session = summaries.find((s) => s.date === today) ?? null
  const plan = session ? planFor(session) : null
  const next = summaries.find((s) => s.date > today && s.state !== 'done') ?? null
  const week = weekOf(today, r.campaign)
  return {
    date: today,
    session,
    summary: plan?.summary ?? null,
    items: plan?.items ?? [],
    next: next ? { ...next, summary: planFor(next).summary } : null,
    stillOpen: week ? summaries.filter((s) => s.week === week && s.date < today && s.state === 'open') : [],
  }
}

export function gameState(r: GameRecords, now: Now): GameState {
  const today = now.date
  const events = eventsOf(r)
  const xp = sumXp(events)
  const week = weekOf(today, r.campaign)
  const current = effectiveWeek(today, r.campaign)
  const summaries = r.campaign.schedule.map((s) => summarize(s, r, today))

  const todays = summaries.find((s) => s.date === today) ?? null
  const openThisWeek = summaries.filter((s) => s.week === current && s.state === 'open')
  const upcoming = summaries.find((s) => s.state === 'upcoming') ?? null
  const mission =
    todays && todays.state === 'open'
      ? todays
      : (openThisWeek.find((s) => s.date >= today) ?? openThisWeek[0] ?? (week ? upcoming : null))

  const { start, end } = weekRange(current, r.campaign)
  const days: DayCell[] = []
  for (let d = start; d <= end; d = addDays(d, 1)) {
    days.push({
      date: d,
      weekday: weekdayOf(d),
      session: summaries.find((s) => s.date === d) ?? null,
      isToday: d === today,
    })
  }

  const lastCheckIn = [...r.checkIns].sort((a, b) => b.week - a.week)[0]
  const pausedNote =
    week && lastCheckIn?.result === 'pause' && lastCheckIn.week === week - 1
      ? 'Last check-in paused training. Resume when you feel well: nothing is lost by waiting.'
      : null

  return {
    today,
    campaign: { plan: r.campaign.plan, start: r.campaign.start, end: r.campaign.end },
    dayNumber: dayNumber(today, r.campaign),
    week,
    level: levelFor(r, current),
    xp,
    rank: rankInfo(xp),
    totalSessions: r.campaign.schedule.length,
    doneSessions: summaries.filter((s) => s.state === 'done').length,
    pot: potTotal(r.logs),
    baselineSaved: readBaseline(r) !== null,
    mission,
    restDay: !todays,
    days,
    weeks: WEEKS.map((w) => weekSummary(w, r, now)),
    pausedNote,
    walkToday: r.walks.find((w) => w.date === today) ?? null,
    reminder: reminder(r, today, summaries),
  }
}

export function sessionDetail(s: ScheduledSession, r: GameRecords, now: Now): SessionDetail {
  const level = levelFor(r, s.week)
  const volume = volumeFor(level, s.week, r.logs, r.campaign)
  const names: readonly string[] =
    s.kind === 'cardio' || s.kind === 'adventure' || s.kind === 'walk' || s.kind === 'longWalk'
      ? []
      : EXERCISES[s.kind]
  const segments =
    s.kind === 'cardio'
      ? runSegments(level)
      : s.kind === 'walk' || s.kind === 'longWalk'
        ? walkSegments(s.kind, level)
        : null
  return {
    session: summarize(s, r, now.date),
    level,
    sets: volume.sets,
    rounds: roundsFor(s.kind, volume.rounds),
    run: segments
      ? {
          description: isWalk(s.kind) ? 'An easy, steady walk' : describeRun(level),
          segments,
          totalMinutes: segments.reduce((t, x) => t + x.minutes, 0),
        }
      : null,
    exercises: names.map((name) => ({
      name,
      advice:
        s.kind === 'home' || isYoga(s.kind)
          ? { lastDate: null, lastSets: [], addWeight: false }
          : weightAdvice(
              name,
              r.logs.filter((l) => l.id !== s.id),
            ),
    })),
    adjustment: adjustmentFor(s, r.logs, r.campaign),
    allowedDates: allowedDates(s.week, now.date, r.campaign),
  }
}

/** Whether a partner has answered an excuse, which settles the check-in it belongs to. */
export const isAnswered = (log: LoggedSession) =>
  log.review !== undefined && (log.review.round > 1 || ['approved', 'declined'].includes(log.review.state))

export function checkInPreview(
  week: Week,
  r: GameRecords,
  now: Now,
  partner: PartnerLink | null,
): CheckInPreview {
  const sessions = r.campaign.schedule.filter((s) => s.week === week)
  const averages = weeklyAverages(r.body, 'weight', r.campaign)
  const avg = averages.find((a) => a.week === week)
  const prev = averages.find((a) => a.week === week - 1)
  const submitted = r.checkIns.find((c) => c.week === week) ?? null
  return {
    week,
    name: weekInfo(week, r.campaign.plan).name,
    open: isCheckInOpen(week, now, r.campaign),
    opensOn: checkInOpensOn(week, r.campaign),
    submitted,
    doneCount: sessions.filter((s) => r.logs.some((l) => l.id === s.id && l.status === 'done')).length,
    xpEarned: sumXp(eventsOf(r).filter((e) => e.week === week)),
    weightAverage: avg?.average ?? null,
    weightChange: avg && prev ? Math.round((avg.average - prev.average) * 10) / 10 : null,
    unfinished: unfinishedSessions(week, r.logs, r.campaign)
      .map((s) => summarize(s, r, now.date))
      .filter((s) => !submitted || s.state === 'missed'),
    partner,
    canUndo: !r.logs.some((l) => weekOf(l.date, r.campaign) === week && isAnswered(l)),
  }
}

function formatPerformance(metric: string, p: Performance, r: GameRecords): string {
  const known = METRIC_LABEL[metric]
  if (known) return `${p.value}${known.unit ? ` ${known.unit}` : ''}`
  // Strength: show the set behind the score, never the score itself.
  const set = r.logs
    .find((l) => `${l.id}:${metric}` === p.id)
    ?.sets?.filter((s) => s.exercise === metric)
    .sort((a, b) => strengthScore(b.kg, b.reps) - strengthScore(a.kg, a.reps))[0]
  if (set) return `${set.kg} kg × ${set.reps}`
  return p.value.toFixed(1)
}

export function records(r: GameRecords): RecordRow[] {
  const byMetric = new Map<string, Performance[]>()
  for (const p of allPerformances(r).sort((a, b) => a.date.localeCompare(b.date))) {
    byMetric.set(p.metric, [...(byMetric.get(p.metric) ?? []), p])
  }
  const rows: RecordRow[] = []
  for (const [metric, list] of byMetric) {
    const [first, ...rest] = list
    if (!first) continue
    const best = rest.reduce((m, p) => (p.value > m.value ? p : m), first)
    rows.push({
      metric,
      label: METRIC_LABEL[metric]?.label ?? (metric === PLANK_EXERCISE ? 'Plank' : metric),
      first: formatPerformance(metric, first, r),
      best: formatPerformance(metric, best, r),
      improved: best.value > first.value,
    })
  }
  return rows.sort((a, b) => Number(b.improved) - Number(a.improved) || a.label.localeCompare(b.label))
}

export function progress(r: GameRecords): ProgressData {
  const weeklyWeights = weeklyAverages(r.body, 'weight', r.campaign)
  const events = eventsOf(r)
  return {
    healthDays: r.healthDays,
    targetWeight: r.settings.targetWeight,
    baseline: readBaseline(r),
    weights: r.body.filter((b) => b.type === 'weight').sort((a, b) => a.date.localeCompare(b.date)),
    waists: r.body.filter((b) => b.type === 'waist').sort((a, b) => a.date.localeCompare(b.date)),
    weeklyWeights,
    weeklyWaists: weeklyAverages(r.body, 'waist', r.campaign),
    forecast: forecastEnd(weeklyWeights),
    tooFast: losingTooFast(weeklyWeights),
    records: records(r),
    doneSessions: r.logs.filter((l) => l.status === 'done').length,
    totalSessions: r.campaign.schedule.length,
    pot: potTotal(r.logs),
    xpByWeek: WEEKS.map((week) => ({ week, xp: sumXp(events.filter((e) => e.week === week)) })),
  }
}

export function badgeList(r: GameRecords) {
  return badges({
    logs: r.logs,
    performances: allPerformances(r),
    weeklyWeights: weeklyAverages(r.body, 'weight', r.campaign),
    targetWeight: r.settings.targetWeight,
    campaign: r.campaign,
  })
}
