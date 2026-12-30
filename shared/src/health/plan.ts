/**
 * Turns normalised health entries into an import plan: for each entry, what it would fill in the campaign
 * and whether that needs the player's say. The backend builds the plan for the preview, and builds it again
 * on apply, so nothing the browser sends can skip these rules.
 */
import { STANDARD, weekOf } from '../plan.js'
import { parseSessionId, type LoggedSession } from '../sessions.js'
import type { BonusWalk, Campaign, DateStr, SessionKind, Week } from '../types.js'
import type { Level } from '../weeks.js'
import type { HealthEntry, WorkoutEntry } from './types.js'

export type ImportTarget =
  | { type: 'session'; sessionId: string }
  | { type: 'walk'; date: DateStr }
  | { type: 'weight'; date: DateStr }
  | { type: 'waist'; date: DateStr }
  | { type: 'steps'; date: DateStr }
  | { type: 'sleep'; date: DateStr }

/**
 * new: fills something empty. choose: fits more than one thing, so the player picks. conflict: would replace
 * an entry made by hand, so it needs an explicit yes. already: this exact entry was imported before.
 * skipped: cannot be used, with the reason.
 */
export type ImportStatus = 'new' | 'choose' | 'conflict' | 'already' | 'skipped'

export interface ImportItem {
  id: string
  kind: HealthEntry['kind']
  date: DateStr
  label: string
  status: ImportStatus
  /** What a tick does. For 'choose', the suggested option. */
  target: ImportTarget | null
  options: ImportTarget[]
  note: string
  /** Ticked in the preview to start with. Conflicts never are: replacing a manual entry needs a yes. */
  selected: boolean
}

export interface ImportContext {
  today: DateStr
  logs: LoggedSession[]
  walks: BonusWalk[]
  body: { type: 'weight' | 'waist'; date: DateStr; value: number; source: 'manual' | 'health' }[]
  healthDays: { date: DateStr; steps: number | null; sleepMinutes: number | null }[]
  levelForWeek: (week: Week) => Level
  campaign?: Campaign
}

const KIND_FOR: Record<WorkoutEntry['activity'], SessionKind[]> = {
  running: ['cardio'],
  walking: ['cardio'],
  hiking: ['adventure'],
  cycling: ['adventure'],
  strength: ['strengthA', 'strengthB'],
  other: [],
}

/** The sessions a workout can fill in the yoga plan. Phones report yoga as "other", with its own name. */
function yogaKindsFor(w: WorkoutEntry): SessionKind[] {
  if (w.activity === 'walking' || w.activity === 'hiking') return ['walk', 'longWalk']
  return w.activity === 'other' && /yoga/i.test(w.rawActivity)
    ? ['yogaFlow', 'yogaBalance', 'yogaRestore']
    : []
}

const ACTIVITY_NAME: Record<WorkoutEntry['activity'], string> = {
  running: 'Run',
  walking: 'Walk',
  hiking: 'Hike',
  cycling: 'Ride',
  strength: 'Strength workout',
  other: 'Workout',
}

export const BONUS_WALK_MINUTES = 20

const round1 = (n: number) => Math.round(n * 10) / 10

function workoutLabel(w: WorkoutEntry): string {
  const name = w.activity === 'other' ? w.rawActivity : ACTIVITY_NAME[w.activity]
  return `${name}, ${Math.round(w.minutes)} min${w.km ? `, ${round1(w.km).toFixed(1)} km` : ''}`
}

const sameTarget = (a: ImportTarget, b: ImportTarget) => JSON.stringify(a) === JSON.stringify(b)

function overlapShare(a: WorkoutEntry, b: WorkoutEntry): number {
  const start = Math.max(Date.parse(a.start), Date.parse(b.start))
  const end = Math.min(Date.parse(a.end), Date.parse(b.end))
  const shorter = Math.min(Date.parse(a.end) - Date.parse(a.start), Date.parse(b.end) - Date.parse(b.start))
  return end > start && shorter > 0 ? (end - start) / shorter : 0
}

function skipped(e: HealthEntry, label: string, note: string): ImportItem {
  return {
    id: e.id,
    kind: e.kind,
    date: e.date,
    label,
    status: 'skipped',
    target: null,
    options: [],
    note,
    selected: false,
  }
}

export function buildImportPlan(entries: HealthEntry[], ctx: ImportContext): ImportItem[] {
  const items: ImportItem[] = []
  const campaign = ctx.campaign ?? STANDARD
  const yoga = campaign.plan === 'yoga'
  const kindsFor = (w: WorkoutEntry) => (yoga ? yogaKindsFor(w) : KIND_FOR[w.activity])
  const outside = (e: HealthEntry) =>
    e.date < campaign.start || e.date > campaign.end
      ? 'Outside the campaign'
      : e.date > ctx.today
        ? 'In the future'
        : null

  // Body measurements: the first reading of each day, as the plan weighs in on mornings.
  for (const type of ['weight', 'waist'] as const) {
    const list = entries
      .filter((e): e is Extract<HealthEntry, { kind: typeof type }> => e.kind === type)
      .sort((a, b) => a.date.localeCompare(b.date) || a.time.localeCompare(b.time))
    const seen = new Set<DateStr>()
    for (const e of list) {
      const value = e.kind === 'weight' ? e.kg : e.cm
      const unit = e.kind === 'weight' ? 'kg' : 'cm'
      const label = `${type === 'weight' ? 'Weight' : 'Waist'} ${round1(value)} ${unit}`
      const why = outside(e)
      if (why) {
        items.push(skipped(e, label, why))
        continue
      }
      if (seen.has(e.date)) {
        items.push(skipped(e, label, `A later reading on the same day (${e.time})`))
        continue
      }
      seen.add(e.date)
      const target: ImportTarget = { type, date: e.date }
      const existing = ctx.body.find((b) => b.type === type && b.date === e.date)
      if (existing && Math.abs(existing.value - value) < 0.05) {
        items.push({ ...skipped(e, label, 'Already recorded'), status: 'already' })
      } else if (existing?.source === 'manual') {
        items.push({
          id: e.id,
          kind: e.kind,
          date: e.date,
          label,
          status: 'conflict',
          target,
          options: [target],
          note: `You entered ${round1(existing.value)} ${unit} by hand. Replace it?`,
          selected: false,
        })
      } else {
        items.push({
          id: e.id,
          kind: e.kind,
          date: e.date,
          label,
          status: 'new',
          target,
          options: [target],
          note: existing ? 'Updates the earlier import' : 'New measurement',
          selected: true,
        })
      }
    }
  }

  // Daily steps and sleep: shown on Progress, never part of XP.
  for (const e of entries) {
    if (e.kind !== 'steps' && e.kind !== 'sleep') continue
    const label =
      e.kind === 'steps'
        ? `${e.steps.toLocaleString('en-GB')} steps`
        : `${Math.floor(e.minutes / 60)} h ${Math.round(e.minutes % 60)} min sleep`
    const why = outside(e)
    if (why) {
      items.push(skipped(e, label, why))
      continue
    }
    const day = ctx.healthDays.find((d) => d.date === e.date)
    const current = e.kind === 'steps' ? day?.steps : day?.sleepMinutes
    const value = e.kind === 'steps' ? e.steps : e.minutes
    const target: ImportTarget = { type: e.kind, date: e.date }
    items.push(
      current === value
        ? { ...skipped(e, label, 'Already imported'), status: 'already' }
        : {
            id: e.id,
            kind: e.kind,
            date: e.date,
            label,
            status: 'new',
            target,
            options: [target],
            note: 'For display on Progress',
            selected: true,
          },
    )
  }

  // Workouts. The same workout recorded by phone and watch is kept once: the longer one, or the one with distance.
  const workouts = entries
    .filter((e): e is WorkoutEntry => e.kind === 'workout')
    .sort((a, b) => b.minutes - a.minutes || Number(b.km !== null) - Number(a.km !== null))
  const kept: WorkoutEntry[] = []
  const claimed = new Map<string, string>() // target key -> label of the workout that took it
  const key = (t: ImportTarget) => JSON.stringify(t)
  const ordered: { w: WorkoutEntry; dupOf?: WorkoutEntry }[] = []
  for (const w of workouts) {
    const dupOf = kept.find(
      (k) => k.activity === w.activity && k.source !== w.source && overlapShare(k, w) >= 0.5,
    )
    if (!dupOf) kept.push(w)
    ordered.push({ w, dupOf })
  }
  ordered.sort((a, b) => a.w.start.localeCompare(b.w.start))

  for (const { w, dupOf } of ordered) {
    const label = workoutLabel(w)
    const why = outside(w)
    if (why) {
      items.push(skipped(w, label, why))
      continue
    }
    if (dupOf) {
      items.push(skipped(w, label, `The same workout as ${dupOf.source} recorded`))
      continue
    }
    if (w.activity === 'other' && kindsFor(w).length === 0) {
      items.push(skipped(w, label, `${w.rawActivity} is not a Project 80 session type`))
      continue
    }
    const week = weekOf(w.date, campaign)
    if (!week) {
      items.push(skipped(w, label, 'Outside the campaign'))
      continue
    }

    // A repeat import: this exact workout already fills a session or the day's walk.
    const doneBy = ctx.logs.find((l) => l.details?.healthId === w.id)
    const walk = ctx.walks.find((x) => x.date === w.date)
    if (
      doneBy ||
      (w.activity === 'walking' &&
        walk?.source === 'health' &&
        Math.round(walk.minutes) === Math.round(w.minutes))
    ) {
      items.push({ ...skipped(w, label, 'Already imported'), status: 'already' })
      continue
    }

    const options: ImportTarget[] = []
    const conflicts: string[] = []
    const sessions = campaign.schedule
      .filter((s) => s.week === week && kindsFor(w).includes(s.kind))
      .sort(
        (a, b) =>
          Math.abs(Date.parse(a.date) - Date.parse(w.date)) -
          Math.abs(Date.parse(b.date) - Date.parse(w.date)),
      )
    for (const s of sessions) {
      // A walk only counts as the cardio session at level 1, where the run is a brisk walk.
      if (!yoga && w.activity === 'walking' && ctx.levelForWeek(week) !== 1) continue
      const log = ctx.logs.find((l) => l.id === s.id)
      const target: ImportTarget = { type: 'session', sessionId: s.id }
      if (claimed.has(key(target))) continue
      if (log?.status === 'missed') continue
      if (log?.status === 'done') conflicts.push(s.id)
      options.push(target)
    }
    if (w.activity === 'walking' && w.minutes >= BONUS_WALK_MINUTES) {
      const target: ImportTarget = { type: 'walk', date: w.date }
      if (!claimed.has(key(target))) {
        if (walk) conflicts.push(`walk-${w.date}`)
        options.push(target)
      }
    }

    const free = options.filter(
      (o) => !conflicts.includes(o.type === 'session' ? o.sessionId : `walk-${o.date}`),
    )
    const note = (t: ImportTarget) => describeTarget(t, w)
    if (free.length > 0) {
      // Walks default to the bonus walk, unless walking is the plan; everything else to the nearest open session.
      // free is not empty here, so free[0] exists.
      const first = free[0]
      const preferred =
        !yoga && w.activity === 'walking' ? (free.find((o) => o.type === 'walk') ?? first) : first
      claimed.set(key(preferred), label)
      items.push({
        id: w.id,
        kind: w.kind,
        date: w.date,
        label,
        status: free.length > 1 ? 'choose' : 'new',
        target: preferred,
        options: free,
        note: free.length > 1 ? `Could be ${free.map(note).join(' or ')}` : capitalise(note(preferred)),
        selected: true,
      })
    } else if (options.length > 0) {
      const target = options[0]
      items.push({
        id: w.id,
        kind: w.kind,
        date: w.date,
        label,
        status: 'conflict',
        target,
        options,
        note: `${capitalise(note(target))} is already logged. Replace it?`,
        selected: false,
      })
    } else {
      const reason =
        w.activity === 'walking' && w.minutes < BONUS_WALK_MINUTES
          ? `Under ${BONUS_WALK_MINUTES} minutes, so not a bonus walk`
          : sessions.length === 0 && w.activity !== 'walking'
            ? 'No matching session that week'
            : 'Its session is already matched, or was marked missed at the check-in'
      items.push(skipped(w, label, reason))
    }
  }

  return items.sort((a, b) => a.date.localeCompare(b.date) || a.kind.localeCompare(b.kind))
}

const capitalise = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)

const KIND_NOTE: Record<SessionKind, string> = {
  strengthA: 'Strength A',
  strengthB: 'Strength B',
  cardio: 'the cardio session',
  home: 'the home workout',
  adventure: 'adventure day',
  yogaFlow: 'the yoga flow',
  yogaBalance: 'balance yoga',
  yogaRestore: 'restorative yoga',
  walk: 'the easy walk',
  longWalk: 'the long walk',
}

export function describeTarget(t: ImportTarget, w?: WorkoutEntry): string {
  if (t.type === 'session') {
    const s = parseSessionId(t.sessionId)
    const base = s ? `${KIND_NOTE[s.kind]}, week ${s.week}` : t.sessionId
    return w?.activity === 'strength' ? `${base} (add your sets after)` : base
  }
  if (t.type === 'walk') return 'a bonus walk'
  return t.type
}

export const isSameTarget = sameTarget
