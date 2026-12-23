import {
  KIND_LABEL,
  LEVEL_VOLUME,
  METRIC_LABEL,
  describeRun,
  type Level,
  type ScheduledSession,
  type SessionKind,
  type XpEvent,
} from '@project80/shared'

const ROUTE: Record<SessionKind, string> = {
  strengthA: 'strength',
  strengthB: 'strength',
  cardio: 'run',
  home: 'home',
  adventure: 'adventure',
}

export const sessionPath = (s: Pick<ScheduledSession, 'id' | 'kind'>) => `/${ROUTE[s.kind]}/${s.id}`

/** XP events carry the session kind as their label; show people the name instead. */
export function eventLabel(e: XpEvent): string {
  if (e.label in KIND_LABEL) return KIND_LABEL[e.label as SessionKind]
  const record = /^Record: (.+)$/.exec(e.label)?.[1]
  return record ? `New record: ${METRIC_LABEL[record]?.label ?? record}` : e.label
}

const LONG = new Intl.DateTimeFormat('en-GB', {
  weekday: 'long',
  day: 'numeric',
  month: 'long',
  timeZone: 'UTC',
})

/** "Tuesday 12 January" from a YYYY-MM-DD string, without time-zone surprises. */
export function formatLong(date: string): string {
  const [y = 1970, m = 1, d = 1] = date.split('-').map(Number)
  return LONG.format(new Date(Date.UTC(y, m - 1, d)))
}

export const kg = (n: number) => `${n.toFixed(1)} kg`

/** One line about what a session asks for at a training level. */
export function missionLine(kind: SessionKind, level: Level): string {
  const { sets, rounds } = LEVEL_VOLUME[level]
  switch (kind) {
    case 'cardio':
      return `${describeRun(level)}, plus 5 min warm-up and cool-down.`
    case 'strengthA':
    case 'strengthB':
      return `Six exercises, ${sets} sets of 10 to 12 reps.`
    case 'home':
      return `Five-move circuit, ${rounds} rounds.`
    case 'adventure':
      return 'Get outside: a hike, ride, swim or long walk. Anything active counts.'
  }
}
