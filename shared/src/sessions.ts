import { strengthScore } from './engine.js'
import { STANDARD } from './plan.js'
import type {
  Campaign,
  DateStr,
  MissReason,
  Performance,
  ScheduledSession,
  SessionKind,
  SessionLog,
  SetEntry,
  Week,
} from './types.js'

export const KIND_LABEL: Record<SessionKind, string> = {
  strengthA: 'Strength A, upper body',
  strengthB: 'Strength B, lower body',
  cardio: 'Cardio',
  home: 'Home workout',
  adventure: 'Adventure day',
  yogaFlow: 'Yoga flow',
  yogaBalance: 'Balance yoga',
  yogaRestore: 'Restorative yoga',
  walk: 'Easy walk',
  longWalk: 'Long walk',
}

/** Extra facts a log can carry, depending on the session type. */
export interface SessionDetails {
  /** Run timer: intervals the player skipped. */
  intervalsSkipped?: number
  /** Run timer: the longest jog finished without skipping, in minutes. */
  longestJogMinutes?: number
  /** Run: the longest distance covered without stopping, in km. */
  continuousKm?: number
  /** Home circuit: rounds finished. */
  rounds?: number
  /** Adventure day: what the player did. */
  activity?: string
  /** Set when the log came from a health import: the import entry's id, so a repeat import is recognised. */
  healthId?: string
}

export type LoggedSession = SessionLog & { details?: SessionDetails }

/** Metric names for performances. Every value is "higher is better". */
export const METRIC = {
  plank: 'plank',
  pushUps: 'push-ups',
  longestJog: 'longest-jog',
  continuousKm: 'continuous-run-km',
  treePose: 'tree-pose',
  warrior: 'warrior-two',
} as const

export const METRIC_LABEL: Record<string, { label: string; unit: string }> = {
  [METRIC.plank]: { label: 'Plank', unit: 's' },
  [METRIC.pushUps]: { label: 'Push-ups', unit: '' },
  [METRIC.longestJog]: { label: 'Longest jog', unit: 'min' },
  [METRIC.continuousKm]: { label: 'Run without stopping', unit: 'km' },
  [METRIC.treePose]: { label: 'Tree pose, each side', unit: 's' },
  [METRIC.warrior]: { label: 'Warrior II, each side', unit: 's' },
}

/** The plank in Strength B is held for time, so its "reps" are seconds. */
export const PLANK_EXERCISE = 'Planks'

export function sessionById(id: string, campaign: Campaign = STANDARD): ScheduledSession | undefined {
  return campaign.schedule.find((s) => s.id === id)
}

/** The week and kind a session id names, whichever plan it belongs to. */
export function parseSessionId(id: string): { week: Week; kind: SessionKind } | null {
  const [, week, kind = ''] = /^w([1-6])-(\w+)$/.exec(id) ?? []
  return Object.hasOwn(KIND_LABEL, kind) ? { week: Number(week) as Week, kind: kind as SessionKind } : null
}

/**
 * Performances that follow from session logs. They are derived on every read rather than stored,
 * so undoing or editing a log can never leave a stale record behind.
 */
export function performancesFromLogs(logs: LoggedSession[]): Performance[] {
  const out: Performance[] = []
  for (const log of logs) {
    if (log.status !== 'done') continue
    const best = new Map<string, number>()
    for (const set of log.sets ?? []) {
      const [metric, value] =
        set.exercise === PLANK_EXERCISE
          ? [METRIC.plank, set.reps]
          : [set.exercise, strengthScore(set.kg, set.reps)]
      if (value > 0 && value > (best.get(metric) ?? 0)) best.set(metric, value)
    }
    for (const [metric, value] of best) out.push({ id: `${log.id}:${metric}`, metric, value, date: log.date })
    const { longestJogMinutes, continuousKm } = log.details ?? {}
    if (longestJogMinutes && longestJogMinutes > 0)
      out.push({
        id: `${log.id}:${METRIC.longestJog}`,
        metric: METRIC.longestJog,
        value: longestJogMinutes,
        date: log.date,
      })
    if (continuousKm && continuousKm > 0)
      out.push({
        id: `${log.id}:${METRIC.continuousKm}`,
        metric: METRIC.continuousKm,
        value: continuousKm,
        date: log.date,
      })
  }
  return out
}

export interface WeightAdvice {
  lastDate: DateStr | null
  lastSets: SetEntry[]
  /** True when every set last time reached 12 reps. */
  addWeight: boolean
}

/** If every set reached 12 reps last time, suggest the next weight up. Otherwise keep the weight. */
export function weightAdvice(exercise: string, logs: LoggedSession[], before?: DateStr): WeightAdvice {
  const previous = logs
    .filter((l) => l.status === 'done' && (!before || l.date < before))
    .filter((l) => l.sets?.some((s) => s.exercise === exercise))
    .sort((a, b) => b.date.localeCompare(a.date))[0] as LoggedSession | undefined
  const lastSets = previous?.sets?.filter((s) => s.exercise === exercise) ?? []
  return {
    lastDate: previous?.date ?? null,
    lastSets,
    addWeight: exercise !== PLANK_EXERCISE && lastSets.length > 0 && lastSets.every((s) => s.reps >= 12),
  }
}

const ADJUSTMENT: Record<MissReason, string> = {
  bored: 'Last time this got boring. Take it outdoors, or swap one exercise.',
  time: 'Short on time? A 15-minute version counts this week.',
  sore: 'You were sore last week, so this week is two sets or rounds.',
  ill: 'Resume when you feel well. Nothing here is worth training ill for.',
  circumstances: 'Last week was rescheduled. Fit this in on any day this week.',
}

/** What last week's check-in changes about this session, if anything. */
export function adjustmentFor(
  session: ScheduledSession,
  logs: SessionLog[],
  campaign: Campaign = STANDARD,
): string | null {
  if (session.week === 1) return null
  const previous = campaign.schedule.find((s) => s.week === session.week - 1 && s.kind === session.kind)
  const miss = previous && logs.find((l) => l.id === previous.id && l.status === 'missed')
  return miss && miss.reason ? ADJUSTMENT[miss.reason] : null
}
