/**
 * Request validation. Each schema is checked against the shared API type it parses into,
 * so the frontend's types and the server's validation cannot drift apart without a compile error.
 */
import { z } from 'zod'
import {
  isDateStr,
  isValidTimeZone,
  type Backup,
  type BaselineRequest,
  type BossAttempt,
  type CheckInRequest,
  type ConsentRequest,
  type ImportApplyRequest,
  type ImportRequest,
  EXCUSE_NOTE_MAX,
  MIN_PASSWORD_LENGTH,
  RANKS,
  type ChangePasswordRequest,
  type InviteRequest,
  type LeaderboardRow,
  type LogSessionRequest,
  type ProfileRequest,
  type ReadNotificationsRequest,
  type ReviewDecisionRequest,
  type ReviewItem,
  type Settings,
  type Week,
} from '@project80/shared'
import { displayName } from '../services/names.js'

export const dateStr = z.string().refine(isDateStr, 'Use a real date written as YYYY-MM-DD')
export const week = z.coerce
  .number()
  .int()
  .min(1)
  .max(6)
  .transform((n) => n as Week)

const kg = z.number().min(0).max(400)
const reps = z.number().int().min(0).max(3600)
const minutes = z.number().min(0).max(600)
const km = z.number().min(0).max(100)
const weight = z.number().min(30).max(300)
const waist = z.number().min(40).max(250)
const plank = z.number().int().min(0).max(3600)
const pushUps = z.number().int().min(0).max(500)

export const consentSchema = z.strictObject({
  decision: z.enum(['accept', 'decline']),
  version: z.string().min(1).max(32),
}) satisfies z.ZodType<ConsentRequest>

export const loginSchema = z.object({
  username: z.string().trim().min(1).max(64),
  password: z.string().min(1).max(256),
})

export const changePasswordSchema = z.strictObject({
  currentPassword: z.string().min(1).max(256),
  newPassword: z.string().min(MIN_PASSWORD_LENGTH, `Use at least ${MIN_PASSWORD_LENGTH} characters`).max(256),
}) satisfies z.ZodType<ChangePasswordRequest>

export const logSessionSchema = z.strictObject({
  status: z.literal('done'),
  date: dateStr,
  sets: z
    .array(z.strictObject({ exercise: z.string().min(1).max(64), kg, reps }))
    .max(60)
    .optional(),
  minutes: minutes.optional(),
  km: km.optional(),
  note: z.string().max(500).optional(),
  details: z
    .strictObject({
      intervalsSkipped: z.number().int().min(0).max(100).optional(),
      longestJogMinutes: minutes.optional(),
      continuousKm: km.optional(),
      rounds: z.number().int().min(0).max(10).optional(),
      activity: z.string().trim().min(1).max(80).optional(),
    })
    .optional(),
}) satisfies z.ZodType<LogSessionRequest>

export const baselineSchema = z.strictObject({
  date: dateStr,
  weight,
  waist,
  plank,
  pushUps,
}) satisfies z.ZodType<BaselineRequest>

export const bodyParams = z.object({ type: z.enum(['weight', 'waist']), date: dateStr })
export const bodyValue = z.strictObject({ value: z.number() })
export const BODY_RANGE = { weight, waist } as const

export const walkSchema = z.strictObject({ minutes: z.number().min(1).max(600) })

export const bossAttemptSchema = z.strictObject({
  date: dateStr,
  attempt: z.discriminatedUnion('type', [
    z.strictObject({ type: z.literal('walk'), minutes }),
    z.strictObject({ type: z.literal('intervals') }),
    z.strictObject({ type: z.literal('plank'), seconds: plank }),
    z.strictObject({ type: z.literal('goblet'), kg, reps: z.number().int().min(1).max(100) }),
    z.strictObject({ type: z.literal('jog'), minutes }),
    z.strictObject({ type: z.literal('hold'), seconds: plank }),
    z.strictObject({ type: z.literal('final'), weight, waist, plank, pushUps }),
  ]) satisfies z.ZodType<BossAttempt>,
})

const missReason = z.enum(['bored', 'time', 'sore', 'ill', 'circumstances'])

export const checkInSchema = z.strictObject({
  feel: z.enum(['easy', 'right', 'hard']),
  reasons: z.record(z.string().max(32), missReason),
  notes: z.record(z.string().max(32), z.string().max(EXCUSE_NOTE_MAX)).optional(),
  partnerId: z.uuid().nullable().optional(),
}) satisfies z.ZodType<CheckInRequest>

export const settingsSchema = z.strictObject({
  targetWeight: weight.nullable(),
  timeZone: z.string().min(1).max(64).refine(isValidTimeZone, 'Unknown time zone'),
}) satisfies z.ZodType<Settings>

export const profileSchema = z.strictObject({
  displayName: displayName.nullable(),
  showOnLeaderboard: z.boolean(),
}) satisfies z.ZodType<ProfileRequest>

/** Checked before sending: a row with any other field fails instead of leaking it. */
export const leaderboardSchema = z.array(
  z.strictObject({
    name: z.string().min(1),
    status: z.enum(RANKS.map((r) => r.name)),
    xp: z.number().int().min(0),
  }),
) satisfies z.ZodType<LeaderboardRow[]>

export const emptyBody = z.strictObject({})
export const inviteSchema = z.strictObject({
  name: z.string().min(1).max(64),
}) satisfies z.ZodType<InviteRequest>
export const reviewDecisionSchema = z.strictObject({
  decision: z.enum(['approved', 'declined']),
  round: z.number().int().min(1).max(2),
}) satisfies z.ZodType<ReviewDecisionRequest>
export const readNotificationsSchema = z.strictObject({
  ids: z.array(z.uuid()).max(50),
}) satisfies z.ZodType<ReadNotificationsRequest>

/** Checked before sending, so a partner can never receive more than the excuse itself. */
export const partnerReviewsSchema = z.array(
  z.strictObject({
    id: z.string(),
    round: z.number(),
    name: z.string(),
    workout: z.string(),
    date: dateStr,
    reason: missReason,
    note: z.string().nullable(),
  }),
) satisfies z.ZodType<ReviewItem[]>

const source = z.enum(['manual', 'health'])

export const backupSchema = z.strictObject({
  app: z.literal('project80'),
  version: z.literal(1),
  exportedAt: z.string(),
  data: z.strictObject({
    settings: settingsSchema,
    logs: z
      .array(
        z.strictObject({
          id: z.string().max(32),
          status: z.enum(['done', 'missed']),
          date: dateStr,
          reason: z.enum(['bored', 'time', 'sore', 'ill', 'circumstances']).optional(),
          sets: logSessionSchema.shape.sets,
          minutes: minutes.optional(),
          km: km.optional(),
          note: z.string().max(500).optional(),
          details: logSessionSchema.shape.details,
          source,
          verified: z.boolean(),
        }),
      )
      .max(100),
    walks: z.array(z.strictObject({ id: z.string().max(32), date: dateStr, minutes, source })).max(100),
    performances: z
      .array(
        z.strictObject({
          id: z.string().max(100),
          metric: z.string().max(64),
          value: z.number(),
          date: dateStr,
        }),
      )
      .max(1000),
    bossWins: z.array(z.strictObject({ week, metric: z.string().max(64).optional(), date: dateStr })).max(6),
    body: z
      .array(
        z.strictObject({
          id: z.string().max(32),
          date: dateStr,
          type: z.enum(['weight', 'waist']),
          value: z.number(),
          source: z.enum(['manual', 'health']).optional(),
        }),
      )
      .max(500),
    checkIns: z
      .array(
        z.strictObject({
          week,
          feel: z.enum(['easy', 'right', 'hard']),
          result: z.enum(['advance', 'repeat', 'pause']),
          submittedOn: dateStr,
        }),
      )
      .max(6),
    healthDays: z
      .array(
        z.strictObject({
          date: dateStr,
          steps: z.number().int().min(0).max(200_000).nullable(),
          sleepMinutes: z.number().int().min(0).max(1440).nullable(),
        }),
      )
      .max(500)
      .optional(),
  }),
}) satisfies z.ZodType<Backup>

// Health import: the browser sends only normalised entries, never the export itself. Each is validated again
// here, with limits well above what one person's 40 days can produce.
const entryId = z.string().regex(/^[0-9a-f]{16}$/, 'Invalid entry id')
const isoWithOffset = z
  .string()
  .regex(
    /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:\d{2})$/,
    'Use an ISO 8601 time with an offset',
  )
const timeOfDay = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Use HH:MM')
const sourceName = z.string().trim().min(1).max(80)

const healthEntrySchema = z.discriminatedUnion('kind', [
  z.strictObject({
    kind: z.literal('weight'),
    id: entryId,
    date: dateStr,
    time: timeOfDay,
    kg: weight,
    source: sourceName,
  }),
  z.strictObject({
    kind: z.literal('waist'),
    id: entryId,
    date: dateStr,
    time: timeOfDay,
    cm: waist,
    source: sourceName,
  }),
  z.strictObject({
    kind: z.literal('steps'),
    id: entryId,
    date: dateStr,
    steps: z.number().int().min(0).max(200_000),
  }),
  z.strictObject({
    kind: z.literal('sleep'),
    id: entryId,
    date: dateStr,
    minutes: z.number().min(0).max(1440),
  }),
  z.strictObject({
    kind: z.literal('workout'),
    id: entryId,
    date: dateStr,
    activity: z.enum(['running', 'walking', 'hiking', 'cycling', 'strength', 'other']),
    rawActivity: z.string().trim().min(1).max(80),
    start: isoWithOffset,
    end: isoWithOffset,
    minutes: z.number().min(0).max(1440),
    km: z.number().min(0).max(500).nullable(),
    source: sourceName,
  }),
])

const importTarget = z.discriminatedUnion('type', [
  z.strictObject({ type: z.literal('session'), sessionId: z.string().regex(/^w[1-6]-[a-zA-Z]+$/) }),
  z.strictObject({ type: z.literal('walk'), date: dateStr }),
  z.strictObject({ type: z.literal('weight'), date: dateStr }),
  z.strictObject({ type: z.literal('waist'), date: dateStr }),
  z.strictObject({ type: z.literal('steps'), date: dateStr }),
  z.strictObject({ type: z.literal('sleep'), date: dateStr }),
])

export const importRequestSchema = z.strictObject({
  provider: z.enum(['apple', 'samsung', 'google']),
  entries: z.array(healthEntrySchema).max(3000),
}) satisfies z.ZodType<ImportRequest>

export const importApplySchema = importRequestSchema.extend({
  decisions: z
    .array(
      z.strictObject({ id: entryId, target: importTarget.optional(), overwrite: z.boolean().optional() }),
    )
    .max(3000),
}) satisfies z.ZodType<ImportApplyRequest>
