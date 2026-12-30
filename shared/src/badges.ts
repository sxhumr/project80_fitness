import { isWeekComplete } from './engine.js'
import { STANDARD, isWalk, isYoga } from './plan.js'
import { METRIC, type LoggedSession } from './sessions.js'
import type { Campaign, DateStr, Performance, SessionKind, Week } from './types.js'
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
  campaign?: Campaign
}

const doneLogs = (logs: LoggedSession[]) =>
  logs.filter((l) => l.status === 'done').sort((a, b) => a.date.localeCompare(b.date))

function countKind(
  logs: LoggedSession[],
  campaign: Campaign,
  test: (kind: SessionKind) => boolean,
): LoggedSession[] {
  const kinds = new Map(campaign.schedule.map((s) => [s.id, s.kind]))
  return doneLogs(logs).filter((l) => {
    const kind = kinds.get(l.id)
    return kind !== undefined && test(kind)
  })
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

export function badges({
  logs,
  performances,
  weeklyWeights,
  targetWeight,
  campaign = STANDARD,
}: BadgeData): BadgeStatus[] {
  const yoga = campaign.plan === 'yoga'
  const done = doneLogs(logs)
  const weekOfLog = new Map(campaign.schedule.map((s) => [s.id, s.week]))

  const perWeek = WEEKS.map((w) => done.filter((l) => weekOfLog.get(l.id) === w))
  const consistencyWeek = perWeek.find((l) => l.length >= 3)

  const complete = WEEKS.map((w) => isWeekComplete(w, logs, campaign))
  const pairEnd = WEEKS.find((w, i) => i > 0 && complete[i] && complete[i - 1])

  const longWalk = countKind(logs, campaign, isWalk).find((l) => (l.minutes ?? 0) >= 45)
  const longestKm = performances
    .filter((p) => p.metric === METRIC.continuousKm)
    .sort((a, b) => a.date.localeCompare(b.date))
    .find((p) => p.value >= 2)

  const distance = yoga ? longWalk : longestKm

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
      name: yoga ? 'Distance Walker' : 'Distance Runner',
      rule: yoga ? 'Walk for 45 minutes in one session' : 'Run 2 km without stopping',
      earned: Boolean(distance),
      earnedOn: distance?.date ?? null,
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
      earnedOn: legendaryWeek ? weekRange(legendaryWeek, campaign).end : null,
      progress: null,
    },
    counter(
      'cardio-king',
      'Cardio King',
      yoga ? '10 walks from your plan' : '10 cardio sessions, carries into Season 2',
      countKind(logs, campaign, (k) => k === 'cardio' || isWalk(k)),
      10,
    ),
    counter(
      'iron-will',
      'Iron Will',
      yoga ? '15 yoga sessions' : '20 strength sessions, carries into Season 2',
      countKind(logs, campaign, (k) => k.startsWith('strength') || isYoga(k)),
      yoga ? 15 : 20,
    ),
  ]
}
