/**
 * Apple Health adapter. It reads export.xml as a stream of elements and produces normalised entries.
 *
 * Sources. Apple publishes no specification for export.xml. The identifiers below are Apple's own HealthKit
 * names (developer.apple.com/documentation/healthkit). Element and attribute names come from the DTD Apple
 * embeds at the top of every export (HealthKit export version 17). The date text format
 * ("2026-12-23 06:41:12 +0200") and the use of names for sleep values are confirmed by real exports only.
 */
import { stableId } from './ids.js'
import type { HealthActivity, HealthEntry, NormalisedImport, SkippedSummary, WorkoutEntry } from './types.js'
import { toCm, toKg, toKm, toMinutes } from './units.js'
import type { XmlAttributes, XmlHandlers } from './xml.js'

export const APPLE = {
  bodyMass: 'HKQuantityTypeIdentifierBodyMass',
  waist: 'HKQuantityTypeIdentifierWaistCircumference',
  steps: 'HKQuantityTypeIdentifierStepCount',
  sleep: 'HKCategoryTypeIdentifierSleepAnalysis',
  distancePrefix: 'HKQuantityTypeIdentifierDistance',
} as const

/** Stages that count as asleep. "In bed" overlaps them, so it is left out to avoid counting twice. */
const ASLEEP = new Set([
  'HKCategoryValueSleepAnalysisAsleep', // before iOS 16
  'HKCategoryValueSleepAnalysisAsleepUnspecified',
  'HKCategoryValueSleepAnalysisAsleepCore',
  'HKCategoryValueSleepAnalysisAsleepDeep',
  'HKCategoryValueSleepAnalysisAsleepREM',
])

const ACTIVITY: Record<string, HealthActivity> = {
  HKWorkoutActivityTypeRunning: 'running',
  HKWorkoutActivityTypeWalking: 'walking',
  HKWorkoutActivityTypeHiking: 'hiking',
  HKWorkoutActivityTypeCycling: 'cycling',
  HKWorkoutActivityTypeTraditionalStrengthTraining: 'strength',
  HKWorkoutActivityTypeFunctionalStrengthTraining: 'strength',
}

/** Record types worth parsing. Everything else (heart rate and the like, often millions of rows) is skipped. */
const RECORD_TYPES = [APPLE.bodyMass, APPLE.waist, APPLE.steps, APPLE.sleep]

export function appleAttributeFilter(name: string, raw: string): boolean {
  if (name === 'Record') return RECORD_TYPES.some((t) => raw.includes(t))
  return name === 'Workout' || name === 'WorkoutStatistics'
}

/** True when a file's opening text is an Apple Health export, whatever the file is called. */
export function looksLikeApple(head: string): boolean {
  return /<!DOCTYPE\s+HealthData|<HealthData[\s>]/.test(head)
}

interface AppleTime {
  date: string
  time: string
  iso: string
  ms: number
}

const DATE = /^(\d{4}-\d{2}-\d{2}) (\d{2}):(\d{2}):(\d{2}) ([+-])(\d{2})(\d{2})$/

/** "2026-12-23 06:41:12 +0200": the local date and time come from the text itself, never from a time zone guess. */
export function parseAppleDate(text: string | undefined): AppleTime | null {
  const m = text ? DATE.exec(text.trim()) : null
  if (!m) return null
  const [, date, hh, mm, ss, sign, oh, om] = m
  const iso = `${date}T${hh}:${mm}:${ss}${sign}${oh}:${om}`
  const ms = Date.parse(iso)
  return Number.isNaN(ms) || !date || !hh || !mm ? null : { date, time: `${hh}:${mm}`, iso, ms }
}

const readable = (type: string) =>
  type
    .replace(/^HKWorkoutActivityType/, '')
    .replace(/([a-z])([A-Z])/g, '$1 $2')
    .trim() || 'Workout'

const sourceOf = (attrs: XmlAttributes) =>
  (attrs.sourceName ?? 'Unknown source').trim().slice(0, 80) || 'Unknown source'

const PLAUSIBLE = { kg: [30, 300], cm: [40, 250] } as const

export interface AppleOptions {
  /** Entries before this local date are left out. */
  since: string
  /** Entries after this local date are left out. */
  until: string
}

/**
 * Collects entries from the stream. Feed its handlers to createXmlReader with appleAttributeFilter, then call
 * result(). Steps and sleep are totalled per day and per source, and the highest source wins, so a phone and a
 * watch that both counted the same steps are not added together.
 */
export function createAppleCollector({
  since,
  until,
}: AppleOptions): XmlHandlers & { result: () => NormalisedImport } {
  const entries: HealthEntry[] = []
  const skipped = new Map<string, number>()
  const skip = (reason: string) => skipped.set(reason, (skipped.get(reason) ?? 0) + 1)
  const steps = new Map<string, Map<string, number>>() // date -> source -> total
  // source -> asleep intervals: start ms, end ms, and the local date the interval ends on
  const sleep = new Map<string, [number, number, string][]>()
  const stack: string[] = []
  let workout: { attrs: XmlAttributes; stats: XmlAttributes[] } | null = null
  let sawRoot = false

  const inRange = (date: string) => date >= since && date <= until

  function record(a: XmlAttributes) {
    const start = parseAppleDate(a.startDate)
    const end = parseAppleDate(a.endDate)
    if (!start || !end) return skip('Unreadable date')
    if (a.type === APPLE.sleep) {
      if (!inRange(end.date) || !ASLEEP.has(a.value ?? '')) return
      const list = sleep.get(sourceOf(a)) ?? []
      list.push([start.ms, end.ms, end.date])
      sleep.set(sourceOf(a), list)
      return
    }
    if (!inRange(start.date)) return skip('Before or after the campaign')
    const value = Number(a.value)
    if (a.type === APPLE.steps) {
      if (!Number.isFinite(value) || value < 0) return skip('Unreadable value')
      const day = steps.get(start.date) ?? new Map<string, number>()
      day.set(sourceOf(a), (day.get(sourceOf(a)) ?? 0) + value)
      steps.set(start.date, day)
      return
    }
    const isWeight = a.type === APPLE.bodyMass
    const converted = isWeight ? toKg(value, a.unit) : toCm(value, a.unit)
    if (converted === null) return skip(`Unknown unit "${a.unit ?? ''}"`)
    const [lo, hi] = isWeight ? PLAUSIBLE.kg : PLAUSIBLE.cm
    if (converted < lo || converted > hi) return skip(isWeight ? 'Implausible weight' : 'Implausible waist')
    const rounded = Math.round(converted * 10) / 10
    const id = stableId(a.type, a.startDate, a.endDate, sourceOf(a))
    entries.push(
      isWeight
        ? { kind: 'weight', id, date: start.date, time: start.time, kg: rounded, source: sourceOf(a) }
        : { kind: 'waist', id, date: start.date, time: start.time, cm: rounded, source: sourceOf(a) },
    )
  }

  function finishWorkout(a: XmlAttributes, stats: XmlAttributes[]) {
    const start = parseAppleDate(a.startDate)
    const end = parseAppleDate(a.endDate)
    if (!start || !end) return skip('Unreadable date')
    if (!inRange(start.date)) return skip('Before or after the campaign')
    const type = a.workoutActivityType ?? ''
    const minutes =
      (a.duration ? toMinutes(Number(a.duration), a.durationUnit ?? 'min') : null) ??
      (end.ms - start.ms) / 60_000
    if (!(minutes > 0) || minutes > 1440) return skip('Implausible workout length')
    // Since iOS 16, distance is in WorkoutStatistics; older exports put it on the Workout itself.
    const distanceStat = stats.find((s) => s.type?.startsWith(APPLE.distancePrefix) && s.sum)
    const rawKm = distanceStat
      ? toKm(Number(distanceStat.sum), distanceStat.unit)
      : a.totalDistance
        ? toKm(Number(a.totalDistance), a.totalDistanceUnit)
        : null
    const km = rawKm !== null && rawKm > 0 && rawKm <= 500 ? Math.round(rawKm * 100) / 100 : null
    const entry: WorkoutEntry = {
      kind: 'workout',
      id: stableId('Workout', type, a.startDate, a.endDate, sourceOf(a)),
      date: start.date,
      activity: ACTIVITY[type] ?? 'other',
      rawActivity: readable(type),
      start: start.iso,
      end: end.iso,
      minutes: Math.round(minutes * 10) / 10,
      km,
      source: sourceOf(a),
    }
    entries.push(entry)
  }

  return {
    open(name, attrs, selfClosing) {
      const parent = stack.at(-1)
      if (name === 'HealthData') sawRoot = true
      // Records inside a Workout or Correlation are copies of top-level ones: only top-level records count.
      if (name === 'Record' && parent === 'HealthData' && attrs.type) record(attrs)
      if (name === 'Workout' && parent === 'HealthData') workout = { attrs, stats: [] }
      if (name === 'WorkoutStatistics' && parent === 'Workout' && workout) workout.stats.push(attrs)
      if (!selfClosing) stack.push(name)
    },
    close(name) {
      if (stack.at(-1) === name) stack.pop()
      if (name === 'Workout' && workout && stack.at(-1) === 'HealthData') {
        finishWorkout(workout.attrs, workout.stats)
        workout = null
      }
    },
    result() {
      if (!sawRoot) throw new Error('This is not an Apple Health export: it has no HealthData element.')
      for (const [date, bySource] of steps) {
        entries.push({
          kind: 'steps',
          id: stableId('steps', date),
          date,
          steps: Math.round(Math.max(...bySource.values())),
        })
      }
      // Per source, merge overlapping asleep intervals, then total them by the date each night ended.
      const nights = new Map<string, Map<string, number>>()
      for (const [source, list] of sleep) {
        list.sort((x, y) => x[0] - y[0])
        const merged: [number, number, string][] = []
        for (const [s, e, d] of list) {
          const last = merged.at(-1)
          if (last && s <= last[1]) {
            if (e > last[1]) {
              last[1] = e
              last[2] = d
            }
          } else merged.push([s, e, d])
        }
        for (const [s, e, date] of merged) {
          const night = nights.get(date) ?? new Map<string, number>()
          night.set(source, (night.get(source) ?? 0) + (e - s) / 60_000)
          nights.set(date, night)
        }
      }
      for (const [date, bySource] of nights) {
        entries.push({
          kind: 'sleep',
          id: stableId('sleep', date),
          date,
          minutes: Math.round(Math.max(...bySource.values())),
        })
      }
      const summary: SkippedSummary[] = [...skipped].map(([reason, count]) => ({ reason, count }))
      return { provider: 'apple', entries, skipped: summary }
    },
  }
}
