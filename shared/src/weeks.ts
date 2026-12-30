import { EXERCISES, RUNS, STANDARD, WALKS, addDays } from './plan.js'
import type { Campaign, CheckIn, DateStr, SessionKind, SessionLog, PlanId, Week } from './types.js'

export const WEEKS: readonly Week[] = [1, 2, 3, 4, 5, 6]

export const WEEK_INFO: Record<Week, { name: string; effort: string }> = {
  1: { name: 'The Reawakening', effort: '5/10' },
  2: { name: 'Building Momentum', effort: '5–6/10' },
  3: { name: 'Conditioning Phase', effort: '6/10' },
  4: { name: 'The Challenge', effort: '6–7/10' },
  5: { name: 'The Breakthrough', effort: '7/10' },
  6: { name: 'Final Boss', effort: 'Controlled' },
}

const YOGA_WEEK_INFO: typeof WEEK_INFO = {
  1: { name: 'First Breath', effort: '3/10' },
  2: { name: 'Finding Balance', effort: '3–4/10' },
  3: { name: 'Steady Ground', effort: '4/10' },
  4: { name: 'Deeper Roots', effort: '4–5/10' },
  5: { name: 'Open Sky', effort: '5/10' },
  6: { name: 'Full Bloom', effort: 'Gentle' },
}

export const weekInfo = (week: Week, plan: PlanId) => (plan === 'yoga' ? YOGA_WEEK_INFO : WEEK_INFO)[week]

/** First and last day of a campaign week. Week 6 is short: it ends with the campaign. */
export function weekRange(
  week: Week,
  campaign: Pick<Campaign, 'start' | 'end'> = STANDARD,
): { start: DateStr; end: DateStr } {
  const start = addDays(campaign.start, (week - 1) * 7)
  const end = addDays(start, 6)
  return { start, end: end > campaign.end ? campaign.end : end }
}

export function sessionsInWeek(week: Week, campaign: Campaign = STANDARD) {
  return campaign.schedule.filter((s) => s.week === week)
}

export type Level = 1 | 2 | 3 | 4 | 5 | 6

/** Sets per strength exercise and rounds of the home circuit. The changes by level are an assumption. */
export const LEVEL_VOLUME: Record<Level, { sets: number; rounds: number }> = {
  1: { sets: 2, rounds: 2 },
  2: { sets: 2, rounds: 2 },
  3: { sets: 2, rounds: 2 },
  4: { sets: 3, rounds: 3 },
  5: { sets: 3, rounds: 3 },
  6: { sets: 2, rounds: 2 },
}

/**
 * Training level for a week. It starts at 1 and rises only when an earlier check-in said "advance",
 * so it can lag behind the calendar week. Repeating or pausing keeps it where it is.
 */
export function levelForWeek(week: Week, checkIns: Pick<CheckIn, 'week' | 'result'>[]): Level {
  const advances = checkIns.filter((c) => c.week < week && c.result === 'advance').length
  return Math.min(1 + advances, 6) as Level
}

export type RunSegmentKind = 'warmup' | 'jog' | 'walk' | 'cooldown'
export interface RunSegment {
  kind: RunSegmentKind
  minutes: number
  round: number
}

/** The run for a training level: 5 min warm-up, the intervals, then 5 min cool-down. */
export function runSegments(level: Level): RunSegment[] {
  const plan = RUNS[level]
  const segments: RunSegment[] = [{ kind: 'warmup', minutes: 5, round: 0 }]
  for (let round = 1; round <= plan.rounds; round++) {
    if (plan.jog > 0) segments.push({ kind: 'jog', minutes: plan.jog, round })
    if (plan.walk > 0) segments.push({ kind: 'walk', minutes: plan.walk, round })
  }
  segments.push({ kind: 'cooldown', minutes: 5, round: 0 })
  return segments
}

/** A walk at a training level, split so the timer eases in and out. */
export function walkSegments(kind: 'walk' | 'longWalk', level: Level): RunSegment[] {
  return [
    { kind: 'warmup', minutes: 5, round: 0 },
    { kind: 'walk', minutes: WALKS[kind][level] - 10, round: 1 },
    { kind: 'cooldown', minutes: 5, round: 0 },
  ]
}

export function describeRun(level: Level): string {
  const plan = RUNS[level]
  if (level === 1) return `${plan.walk} min brisk walk`
  if (level === 6) return '20 to 25 min continuous easy run, if ready'
  return `${plan.jog} min jog, ${plan.walk} min walk × ${plan.rounds}`
}

/** The restorative class has long holds, so it is done once through. */
export const roundsFor = (kind: SessionKind, rounds: number) => (kind === 'yogaRestore' ? 1 : rounds)

/** Sets and rounds for a week. A "too sore" answer at the last check-in drops both to two. */
export function volumeFor(
  level: Level,
  week: Week,
  logs: SessionLog[],
  campaign: Campaign = STANDARD,
): { sets: number; rounds: number } {
  const base = LEVEL_VOLUME[level]
  const sore =
    week > 1 &&
    sessionsInWeek((week - 1) as Week, campaign).some((s) =>
      logs.some((l) => l.id === s.id && l.status === 'missed' && l.reason === 'sore'),
    )
  return sore ? { sets: Math.min(base.sets, 2), rounds: Math.min(base.rounds, 2) } : base
}

export interface PlanItem {
  label: string
  detail: string
}

/** One line on what a session asks for, for a quick reminder. */
export function planSummary(
  kind: SessionKind,
  level: Level,
  volume: { sets: number; rounds: number },
): string {
  switch (kind) {
    case 'cardio':
      return `${describeRun(level)}, with a 5 min warm-up and cool-down`
    case 'strengthA':
    case 'strengthB':
      return `Six exercises, ${volume.sets} sets each`
    case 'home':
      return `Five-move circuit, ${volume.rounds} rounds`
    case 'adventure':
      return 'Anything active outdoors: a hike, ride, swim or long walk'
    case 'yogaFlow':
      return `Seven gentle poses, ${volume.rounds} rounds`
    case 'yogaBalance':
      return `Seven standing and balance poses, ${volume.rounds} rounds`
    case 'yogaRestore':
      return 'Six slow stretches, held and done once'
    case 'walk':
    case 'longWalk':
      return `${WALKS[kind][level]} min at a pace where you can talk`
  }
}

/** What to do, line by line: exercises with sets and reps, the circuit, or the run's intervals. */
export function planItems(
  kind: SessionKind,
  level: Level,
  volume: { sets: number; rounds: number },
): PlanItem[] {
  switch (kind) {
    case 'strengthA':
    case 'strengthB':
      return EXERCISES[kind].map((name) => ({
        label: name,
        detail: name === 'Planks' ? `${volume.sets} × hold` : `${volume.sets} × 10–12`,
      }))
    case 'home':
    case 'yogaFlow':
    case 'yogaBalance':
    case 'yogaRestore':
      return EXERCISES[kind].map((name) => ({
        label: name,
        detail: `× ${roundsFor(kind, volume.rounds)}`,
      }))
    case 'walk':
    case 'longWalk':
      return [{ label: 'Walk', detail: `${WALKS[kind][level]} min` }]
    case 'cardio': {
      const plan = RUNS[level]
      const main =
        level === 1
          ? { label: 'Brisk walk', detail: `${plan.walk} min` }
          : level === 6
            ? { label: 'Continuous easy run', detail: '20–25 min' }
            : { label: `${plan.jog} min jog, ${plan.walk} min walk`, detail: `× ${plan.rounds}` }
      return [{ label: 'Warm-up walk', detail: '5 min' }, main, { label: 'Cool-down walk', detail: '5 min' }]
    }
    case 'adventure':
      return [{ label: 'Hike, ride, swim or long walk', detail: 'your choice' }]
  }
}
