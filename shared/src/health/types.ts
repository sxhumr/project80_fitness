/**
 * The one format every health-export adapter produces. Adapters for Apple Health, Samsung Health and Google's
 * apps each convert their own files into this; the rest of the app only ever sees these entries.
 * Everything here is already normalised: metric units, local calendar dates, one entry per real-world thing.
 */
import type { DateStr } from '../types.js'

export type HealthProvider = 'apple' | 'samsung' | 'google'

/** Workout types the campaign can use. Everything else is kept as 'other' and skipped with a reason. */
export type HealthActivity = 'running' | 'walking' | 'hiking' | 'cycling' | 'strength' | 'other'

interface Base {
  /** Stable across exports: built from the entry's type, start, end and source, so re-importing matches it. */
  id: string
  /** Local calendar date the entry belongs to, taken from the export's own timestamp text. */
  date: DateStr
}

export interface WeightEntry extends Base {
  kind: 'weight'
  kg: number
  /** Local time of day, HH:MM, to prefer morning readings. */
  time: string
  source: string
}

export interface WaistEntry extends Base {
  kind: 'waist'
  cm: number
  time: string
  source: string
}

/** One day's steps, already de-duplicated: the highest single-source total, never phone plus watch. */
export interface StepsEntry extends Base {
  kind: 'steps'
  steps: number
}

/** One night's sleep, dated by the morning it ended, from the source that recorded the most. */
export interface SleepEntry extends Base {
  kind: 'sleep'
  minutes: number
}

export interface WorkoutEntry extends Base {
  kind: 'workout'
  activity: HealthActivity
  /** The provider's own name for the activity, shown when it maps to 'other'. */
  rawActivity: string
  /** ISO 8601 with the export's own UTC offset. */
  start: string
  end: string
  minutes: number
  km: number | null
  source: string
}

export type HealthEntry = WeightEntry | WaistEntry | StepsEntry | SleepEntry | WorkoutEntry

/** What an adapter left out, counted by reason, so the preview can say so. */
export interface SkippedSummary {
  reason: string
  count: number
}

export interface NormalisedImport {
  provider: HealthProvider
  entries: HealthEntry[]
  skipped: SkippedSummary[]
}
