/**
 * Request and response shapes of the REST API. The backend validates requests with Zod schemas
 * that are checked against these types at compile time; the frontend only ever sees these types.
 */
import type { BadgeStatus } from './badges.js'
import type { Baseline, Boss } from './bosses.js'
import type { LoggedSession, SessionDetails, WeightAdvice } from './sessions.js'
import type {
  BodyEntry,
  BonusWalk,
  Campaign,
  CheckIn,
  CheckInResult,
  DateStr,
  Feel,
  MissReason,
  Performance,
  ScheduledSession,
  SetEntry,
  Week,
  XpEvent,
} from './types.js'
import type { PartnerLink } from './excuses.js'
import type { RankName } from './engine.js'
import type { Level, PlanItem, RunSegment } from './weeks.js'
import type { ImportItem, ImportTarget } from './health/plan.js'
import type { HealthEntry, HealthProvider } from './health/types.js'
import type { ConsentDecision } from './policy.js'
import type { WeeklyAverage } from './weight.js'

/** Owner and player accounts use the game the same way. The demo is read-only. */
export type Role = 'owner' | 'player' | 'demo'

export interface Me {
  username: string
  role: Role
  readOnly: boolean
  /** The name shown on the leaderboard, chosen by the person. Never the username. */
  displayName: string | null
  /** Off until the person turns it on in Settings. */
  showOnLeaderboard: boolean
  /** Whether this person has accepted the current cookie and data policy. */
  consent: { required: boolean; version: string }
}

export interface ConsentRequest {
  decision: 'accept' | 'decline'
  /** The policy version the person was shown, so a stale screen cannot accept a newer policy. */
  version: string
}

export interface ConsentResponse {
  decision: ConsentDecision
  /** Declining signs the person out: the app cannot work without its one essential cookie. */
  signedOut: boolean
}

export interface ApiError {
  error: { code: string; message: string; issues?: { path: string; message: string }[] }
}

export interface RankInfo {
  name: string
  xp: number
  next: { name: string; xp: number } | null
  toNext: number
  /** 0 to 1, progress from this rank to the next. */
  progress: number
}

export type SessionState = 'done' | 'missed' | 'open' | 'upcoming'

export interface SessionSummary extends ScheduledSession {
  title: string
  xp: number
  state: SessionState
  log: LoggedSession | null
}

export interface DayCell {
  date: DateStr
  weekday: string
  session: SessionSummary | null
  isToday: boolean
}

export interface WeekSummary {
  week: Week
  name: string
  effort: string
  start: DateStr
  end: DateStr
  level: Level
  status: 'done' | 'current' | 'ahead'
  sessions: SessionSummary[]
  doneCount: number
  checkIn: CheckIn | null
  checkInOpen: boolean
  boss: Boss & { won: boolean }
}

export interface GameState {
  today: DateStr
  /** The plan this person follows and its first and last day. */
  campaign: Pick<Campaign, 'plan' | 'start' | 'end'>
  dayNumber: number
  /** Null before the campaign starts or after it ends. */
  week: Week | null
  level: Level
  xp: number
  rank: RankInfo
  totalSessions: number
  doneSessions: number
  pot: number
  baselineSaved: boolean
  mission: SessionSummary | null
  /** True when today has no session of its own, so the mission is the next one. */
  restDay: boolean
  days: DayCell[]
  weeks: WeekSummary[]
  pausedNote: string | null
  walkToday: BonusWalk | null
  /** The quick reminder on Today. */
  reminder: TodayReminder
}

export interface TodayReminder {
  date: DateStr
  /** Today's own session, if today has one. */
  session: SessionSummary | null
  summary: string | null
  items: PlanItem[]
  /** The next session after today that is not done yet. */
  next: (SessionSummary & { summary: string }) | null
  /** Sessions from earlier this week that are still open, to catch up on. */
  stillOpen: SessionSummary[]
}

export interface SessionDetail {
  session: SessionSummary
  level: Level
  sets: number
  rounds: number
  run: { description: string; segments: RunSegment[]; totalMinutes: number } | null
  exercises: { name: string; advice: WeightAdvice }[]
  adjustment: string | null
  /** The days this session may be logged on: its own week, up to today. */
  allowedDates: { min: DateStr; max: DateStr } | null
}

export interface XpChange {
  before: number
  after: number
  gained: XpEvent[]
  lost: XpEvent[]
  rankBefore: string
  rankAfter: string
  rankUp: boolean
}

export interface LogSessionRequest {
  status: 'done'
  date: DateStr
  sets?: SetEntry[]
  minutes?: number
  km?: number
  note?: string
  details?: SessionDetails
}

export interface BaselineRequest extends Baseline {
  date: DateStr
}

export interface BodyEntryRequest {
  value: number
}

export interface WalkRequest {
  minutes: number
}

export interface BossDetail {
  boss: Boss
  safety: string
  won: boolean
  record: number | null
  available: boolean
  allowedDates: { min: DateStr; max: DateStr } | null
}

export interface BossResult {
  won: boolean
  message: string
  xp: XpChange
}

export interface CheckInPreview {
  week: Week
  name: string
  open: boolean
  opensOn: DateStr
  submitted: CheckIn | null
  doneCount: number
  xpEarned: number
  weightAverage: number | null
  weightChange: number | null
  unfinished: SessionSummary[]
  /** Who will see the reasons and notes, if anyone. */
  partner: PartnerLink | null
  /** False once a partner has answered one of this week's excuses. */
  canUndo: boolean
}

export interface CheckInRequest {
  /** Optional, by session. */
  notes?: Record<string, string>
  /** The partnership the person was shown, so nothing is shared with someone they were not told about. */
  partnerId?: string | null
  feel: Feel
  reasons: Record<string, MissReason>
}

export interface CheckInResponse {
  result: CheckInResult
  title: string
  why: string
  pot: number
  xp: XpChange
}

export interface RecordRow {
  metric: string
  label: string
  first: string
  best: string
  improved: boolean
}

export interface HealthDay {
  date: DateStr
  steps: number | null
  sleepMinutes: number | null
}

export interface ProgressData {
  /** Daily steps and sleep from health imports, oldest first. Display only. */
  healthDays: HealthDay[]
  targetWeight: number | null
  baseline: (Baseline & { date: DateStr }) | null
  weights: BodyEntry[]
  waists: BodyEntry[]
  weeklyWeights: WeeklyAverage[]
  weeklyWaists: WeeklyAverage[]
  forecast: number | null
  tooFast: boolean
  records: RecordRow[]
  doneSessions: number
  totalSessions: number
  pot: number
  xpByWeek: { week: Week; xp: number }[]
}

export interface BadgesData {
  badges: BadgeStatus[]
}

/** One row of the leaderboard: everything other users may see about a person, and nothing else. */
export interface LeaderboardRow {
  name: string
  status: RankName
  xp: number
}

export interface ChangePasswordRequest {
  currentPassword: string
  newPassword: string
}

export interface ProfileRequest {
  displayName: string | null
  showOnLeaderboard: boolean
}

export interface Settings {
  targetWeight: number | null
  timeZone: string
}

export interface Backup {
  app: 'project80'
  version: 1
  exportedAt: string
  data: {
    settings: Settings
    logs: LoggedSession[]
    walks: BonusWalk[]
    performances: Performance[]
    bossWins: { week: Week; metric?: string; date: DateStr }[]
    body: BodyEntry[]
    checkIns: CheckIn[]
    /** Absent in backups made before health import existed. */
    healthDays?: HealthDay[]
  }
}

export interface RestoreResult {
  restored: Record<keyof Backup['data'], number>
}

export interface ImportRequest {
  provider: HealthProvider
  entries: HealthEntry[]
}

export interface ImportPreview {
  provider: HealthProvider
  items: ImportItem[]
}

export interface ImportDecision {
  id: string
  /** For a 'choose' item: which option. Defaults to the suggested one. */
  target?: ImportTarget
  /** Needed to replace an entry made by hand. */
  overwrite?: boolean
}

export interface ImportApplyRequest extends ImportRequest {
  decisions: ImportDecision[]
}

export interface ImportResult {
  applied: number
  /** Ticked items the server would not apply, with why: for example a conflict without a yes. */
  refused: { id: string; reason: string }[]
  xp: XpChange
}
