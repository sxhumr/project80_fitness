import type { ExcuseStatus } from './excuses.js'

export type DateStr = string // YYYY-MM-DD, local
export type Week = 1 | 2 | 3 | 4 | 5 | 6
export type SessionKind =
  | 'strengthA'
  | 'strengthB'
  | 'cardio'
  | 'home'
  | 'adventure'
  | 'yogaFlow'
  | 'yogaBalance'
  | 'yogaRestore'
  | 'walk'
  | 'longWalk'
/** Which 40-day plan a person follows. */
export type PlanId = 'standard' | 'yoga'
export type MissReason = 'bored' | 'time' | 'sore' | 'ill' | 'circumstances'
export type Feel = 'easy' | 'right' | 'hard'

export interface ScheduledSession {
  id: string // e.g. "w3-cardio"
  week: Week
  date: DateStr
  kind: SessionKind
}

/** One person's 40 days: the plan they follow, its dates and its sessions. */
export interface Campaign {
  plan: PlanId
  start: DateStr
  end: DateStr
  schedule: readonly ScheduledSession[]
}

export interface SetEntry {
  exercise: string
  kg: number
  reps: number
}

export interface SessionLog {
  id: string // same as ScheduledSession.id, so a session can only be logged once
  status: 'done' | 'missed'
  date: DateStr // the day it was actually done
  reason?: MissReason
  sets?: SetEntry[]
  minutes?: number
  km?: number
  note?: string
  source: 'manual' | 'health'
  verified: boolean
  /** Set on a missed workout that an accountability partner reviews. Never part of a backup. */
  review?: ExcuseStatus
}

export interface BonusWalk {
  id: string
  date: DateStr
  minutes: number
  source: 'manual' | 'health'
}

/** Higher must always be better. */
export interface Performance {
  id: string
  metric: string
  value: number
  date: DateStr
}

export interface BossWin {
  week: Week
  metric?: string
}

export interface BodyEntry {
  id: string
  date: DateStr
  type: 'weight' | 'waist'
  value: number
  /** Where the entry came from. Absent means manual, as in backups made before health import existed. */
  source?: 'manual' | 'health'
}

export interface CheckIn {
  week: Week
  feel: Feel
  result: CheckInResult
  submittedOn: DateStr
}

export type CheckInResult = 'advance' | 'repeat' | 'pause'

export interface XpEvent {
  id: string
  label: string
  xp: number
  week: Week
}
