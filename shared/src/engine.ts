import type {
  BonusWalk,
  BossWin,
  Campaign,
  CheckInResult,
  Feel,
  MissReason,
  Performance,
  SessionKind,
  SessionLog,
  Week,
  XpEvent,
} from './types.js'
import { STANDARD, weekOf } from './plan.js'

export const SESSION_XP: Record<SessionKind, number> = {
  strengthA: 25,
  strengthB: 25,
  cardio: 20,
  home: 20,
  adventure: 25,
  yogaFlow: 25,
  yogaBalance: 25,
  yogaRestore: 20,
  walk: 20,
  longWalk: 25,
}
export const RECORD_XP = 15
export const WALK_XP = 10
export const WEEK_BONUS_XP = 50
const WEEKS: Week[] = [1, 2, 3, 4, 5, 6]
const EXCUSED: MissReason[] = ['ill', 'circumstances']

export const RANKS = [
  { name: 'Rookie', xp: 0 },
  { name: 'Contender', xp: 100 },
  { name: 'Warrior', xp: 250 },
  { name: 'Athlete', xp: 450 },
  { name: 'Elite', xp: 700 },
  { name: 'Champion', xp: 1000 },
] as const

export type RankName = (typeof RANKS)[number]['name']

export function rankFor(xp: number) {
  const i = RANKS.findLastIndex((r) => xp >= r.xp)
  const next = (RANKS[i + 1] as (typeof RANKS)[number] | undefined) ?? null
  return { rank: RANKS[Math.max(i, 0)], next, toNext: next ? next.xp - xp : 0 }
}

/** Compares sets of different weight and reps. Internal score: do not show it. */
export const strengthScore = (kg: number, reps: number) => kg * (1 + Math.min(reps, 12) / 30)

/** Ill or genuine circumstances count, unless a partner is still deciding or said "Not this time". */
const isExcused = (log: SessionLog | undefined) =>
  log?.reason !== undefined &&
  EXCUSED.includes(log.reason) &&
  (!log.review || log.review.state === 'approved' || log.review.state === 'unreviewed')

export function isWeekComplete(week: Week, logs: SessionLog[], campaign: Campaign = STANDARD): boolean {
  const byId = new Map(logs.map((l) => [l.id, l]))
  let done = 0
  for (const s of campaign.schedule.filter((x) => x.week === week)) {
    const log = byId.get(s.id)
    if (log?.status === 'done') done++
    else if (!isExcused(log)) return false
  }
  return done >= 3
}

/** First result per metric is the baseline. At most one award per metric per week. */
export function recordEvents(
  performances: Performance[],
  campaign: Campaign = STANDARD,
): (XpEvent & { metric: string })[] {
  const best = new Map<string, number>()
  const events = new Map<string, XpEvent & { metric: string }>()
  for (const p of [...performances].sort((a, b) => a.date.localeCompare(b.date))) {
    const previous = best.get(p.metric)
    if (previous === undefined || p.value > previous) best.set(p.metric, p.value)
    const week = weekOf(p.date, campaign)
    if (previous === undefined || p.value <= previous || !week) continue
    const id = `record-w${week}-${p.metric}`
    events.set(id, { id, label: `Record: ${p.metric}`, xp: RECORD_XP, week, metric: p.metric })
  }
  return [...events.values()]
}

export interface GameData {
  logs: SessionLog[]
  walks: BonusWalk[]
  performances: Performance[]
  bossWins: BossWin[]
}

export function xpEvents(
  { logs, walks, performances, bossWins }: GameData,
  campaign: Campaign = STANDARD,
): XpEvent[] {
  const events = new Map<string, XpEvent>()
  const add = (e: XpEvent) => events.set(e.id, e)
  const scheduled = new Map(campaign.schedule.map((s) => [s.id, s]))

  for (const log of logs) {
    const s = scheduled.get(log.id)
    if (s && log.status === 'done') add({ id: s.id, label: s.kind, xp: SESSION_XP[s.kind], week: s.week })
  }
  for (const w of walks) {
    const week = weekOf(w.date, campaign)
    if (week && w.minutes >= 20) add({ id: `walk-${w.date}`, label: 'Bonus walk', xp: WALK_XP, week })
  }
  const records = recordEvents(performances, campaign)
  records.forEach(({ id, label, xp, week }) => add({ id, label, xp, week }))
  for (const b of bossWins) {
    const alreadyPaid = records.some((r) => r.week === b.week && r.metric === b.metric)
    if (!alreadyPaid) add({ id: `boss-w${b.week}`, label: 'Boss defeated', xp: RECORD_XP, week: b.week })
  }
  for (const week of WEEKS) {
    if (isWeekComplete(week, logs, campaign))
      add({ id: `bonus-w${week}`, label: 'All weekly missions', xp: WEEK_BONUS_XP, week })
  }
  return [...events.values()]
}

export const totalXp = (data: GameData, campaign: Campaign = STANDARD) =>
  xpEvents(data, campaign).reduce((sum, e) => sum + e.xp, 0)

export function checkInResult(
  week: Week,
  logs: SessionLog[],
  feel: Feel,
  campaign: Campaign = STANDARD,
): CheckInResult {
  const ids = new Set(campaign.schedule.filter((s) => s.week === week).map((s) => s.id))
  const mine = logs.filter((l) => ids.has(l.id))
  if (mine.some((l) => l.status === 'missed' && l.reason === 'ill')) return 'pause'
  if (feel === 'hard' || mine.filter((l) => l.status === 'done').length < 3) return 'repeat'
  return 'advance'
}

/** A partner's decision replaces the automatic rule: only "Not this time" costs anything. */
const isCharged = (l: SessionLog) =>
  l.review ? l.review.state === 'declined' : l.reason === 'bored' || l.reason === 'time'

/** Rand owed. Nothing is added while an excuse waits for review, or for 'sore' without a partner. */
export const potTotal = (logs: SessionLog[]) =>
  100 * logs.filter((l) => l.status === 'missed' && isCharged(l)).length
