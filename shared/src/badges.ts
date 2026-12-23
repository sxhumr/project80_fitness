import { isWeekComplete } from './engine.js'
import { SCHEDULE } from './plan.js'
import { METRIC, type LoggedSession } from './sessions.js'
import type { DateStr, Performance, Week } from './types.js'
import type { WeeklyAverage } from './weight.js'
import { WEEKS, weekRange } from './weeks.js'

export type BadgeId =
  | 'first-blood'
  | 'consistency'
  | 'unstoppable'
  | 'distance-runner'
  | 'legendary'
  | 'cardio-king'
  | 'iron-will'

export interface BadgeStatus {
  id: BadgeId
  name: string
  rule: string
  earned: boolean
  /** The day it was earned, where a single day can be named. */
  earnedOn: DateStr | null
  progress: { current: number; target: number } | null
}

export interface BadgeData {
  logs: LoggedSession[]
  performances: Performance[]
  weeklyWeights: WeeklyAverage[]
  targetWeight: number | null
}

const doneLogs = (logs: LoggedSession[]) =>
  logs.filter((l) => l.status === 'done').sort((a, b) => a.date.localeCompare(b.date))

function countKind(logs: LoggedSession[], test: (kind: string) => boolean): LoggedSession[] {
  const kinds = new Map(SCHEDULE.map((s) => [s.id, s.kind]))
  return doneLogs(logs).filter((l) => test(kinds.get(l.id) ?? ''))
}

function counter(
  id: BadgeId,
  name: string,
  rule: string,
  logs: LoggedSession[],
  target: number,
): BadgeStatus {
  const earned = logs.length >= target
  return {
    id,
    name,
    rule,
    earned,
    earnedOn: earned ? logs[target - 1].date : null,
    progress: { current: Math.min(logs.length, target), target },
  }
}

export function badges({ logs, performances, weeklyWeights, targetWeight }: BadgeData): BadgeStatus[] {
  const done = doneLogs(logs)
  const weekOfLog = new Map(SCHEDULE.map((s) => [s.id, s.week]))

  const perWeek = WEEKS.map((w) => done.filter((l) => weekOfLog.get(l.id) === w))
  const consistencyWeek = perWeek.find((l) => l.length >= 3)

  const complete = WEEKS.map((w) => isWeekComplete(w, logs))
  const pairEnd = WEEKS.find((w, i) => i > 0 && complete[i] && complete[i - 1])

  const longestKm = performances
    .filter((p) => p.metric === METRIC.continuousKm)
    .sort((a, b) => a.date.localeCompare(b.date))
    .find((p) => p.value >= 2)

  const legendaryWeek: Week | undefined =
    targetWeight === null ? undefined : weeklyWeights.find((a) => a.average <= targetWeight)?.week

  return [
    {
      id: 'first-blood',
      name: 'First Blood',
      rule: 'Finish your first session',
      earned: done.length > 0,
      earnedOn: done[0]?.date ?? null,
      progress: null,
    },
    {
      id: 'consistency',
      name: 'Consistency',
      rule: 'Three sessions in one week',
      earned: Boolean(consistencyWeek),
      earnedOn: consistencyWeek ? consistencyWeek[2].date : null,
      progress: { current: Math.min(Math.max(...perWeek.map((l) => l.length)), 3), target: 3 },
    },
    {
      id: 'unstoppable',
      name: 'Unstoppable',
      rule: 'Two full weeks in a row',
      earned: pairEnd !== undefined,
      earnedOn: pairEnd ? (perWeek[pairEnd - 1].at(-1)?.date ?? null) : null,
      progress: null,
    },
    {
      id: 'distance-runner',
      name: 'Distance Runner',
      rule: 'Run 2 km without stopping',
      earned: Boolean(longestKm),
      earnedOn: longestKm?.date ?? null,
      progress: null,
    },
    {
      id: 'legendary',
      name: 'Legendary',
      rule:
        targetWeight === null
          ? 'Weekly average reaches your target weight'
          : `Weekly average reaches ${targetWeight} kg`,
      earned: legendaryWeek !== undefined,
      earnedOn: legendaryWeek ? weekRange(legendaryWeek).end : null,
      progress: null,
    },
    counter(
      'cardio-king',
      'Cardio King',
      '10 cardio sessions, carries into Season 2',
      countKind(logs, (k) => k === 'cardio'),
      10,
    ),
    counter(
      'iron-will',
      'Iron Will',
      '20 strength sessions, carries into Season 2',
      countKind(logs, (k) => k.startsWith('strength')),
      20,
    ),
  ]
}
