import { sql } from 'drizzle-orm'
import { index, integer, primaryKey, real, sqliteTable, text, uniqueIndex } from 'drizzle-orm/sqlite-core'
import type { MissReason, NotificationType, PlanId, SetEntry } from '@project80/shared'
import type { SessionDetails } from '@project80/shared'

/**
 * Every game table is keyed by account, so one person's data and another's never mix.
 * XP, rank, badges and records are not stored: they are calculated from these rows on every read.
 */

export const accounts = sqliteTable('accounts', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  username: text('username').notNull().unique(),
  /** Null for the demo account, which cannot sign in with a password. */
  passwordHash: text('password_hash'),
  role: text('role', { enum: ['owner', 'player', 'demo'] }).notNull(),
  /** The name on the leaderboard. Null until one is seeded or chosen in Settings. */
  displayName: text('display_name'),
  /** The display name folded for comparison, so "Sam" and "sam" cannot both be taken. */
  displayNameKey: text('display_name_key').unique(),
  showOnLeaderboard: integer('show_on_leaderboard', { mode: 'boolean' }).notNull().default(false),
  createdAt: integer('created_at', { mode: 'timestamp_ms' })
    .notNull()
    .default(sql`(unixepoch() * 1000)`),
})

export const authSessions = sqliteTable('auth_sessions', {
  /** SHA-256 of the cookie token. The token itself is never stored. */
  id: text('id').primaryKey(),
  accountId: integer('account_id')
    .notNull()
    .references(() => accounts.id, { onDelete: 'cascade' }),
  expiresAt: integer('expires_at', { mode: 'timestamp_ms' }).notNull(),
  createdAt: integer('created_at', { mode: 'timestamp_ms' }).notNull(),
})

export const loginAttempts = sqliteTable('login_attempts', {
  /** "ip:<address>", "user:<name>" or "demo:<address>". */
  key: text('key').primaryKey(),
  count: integer('count').notNull(),
  windowStartedAt: integer('window_started_at', { mode: 'timestamp_ms' }).notNull(),
})

export const settings = sqliteTable('settings', {
  accountId: integer('account_id')
    .primaryKey()
    .references(() => accounts.id, { onDelete: 'cascade' }),
  targetWeight: real('target_weight'),
  timeZone: text('time_zone').notNull().default('UTC'),
  /** The demo always shows the same day of the campaign. Null for real accounts. */
  fixedToday: text('fixed_today'),
  plan: text('plan').$type<PlanId>().notNull().default('standard'),
  /** Day 1 of a plan with no fixed dates. Null for the standard plan. */
  campaignStart: text('campaign_start'),
})

export const sessionLogs = sqliteTable(
  'session_logs',
  {
    accountId: integer('account_id')
      .notNull()
      .references(() => accounts.id, { onDelete: 'cascade' }),
    sessionId: text('session_id').notNull(),
    status: text('status', { enum: ['done', 'missed'] }).notNull(),
    date: text('date').notNull(),
    reason: text('reason').$type<MissReason>(),
    sets: text('sets', { mode: 'json' }).$type<SetEntry[]>(),
    minutes: real('minutes'),
    km: real('km'),
    note: text('note'),
    details: text('details', { mode: 'json' }).$type<SessionDetails>(),
    source: text('source', { enum: ['manual', 'health'] }).notNull(),
    verified: integer('verified', { mode: 'boolean' }).notNull().default(false),
  },
  (t) => [primaryKey({ columns: [t.accountId, t.sessionId] })],
)

export const bonusWalks = sqliteTable(
  'bonus_walks',
  {
    accountId: integer('account_id')
      .notNull()
      .references(() => accounts.id, { onDelete: 'cascade' }),
    date: text('date').notNull(),
    minutes: real('minutes').notNull(),
    source: text('source', { enum: ['manual', 'health'] }).notNull(),
  },
  (t) => [primaryKey({ columns: [t.accountId, t.date] })],
)

/** Measured results that are not part of a session log: the baseline and boss attempts. */
export const performances = sqliteTable(
  'performances',
  {
    accountId: integer('account_id')
      .notNull()
      .references(() => accounts.id, { onDelete: 'cascade' }),
    id: text('id').notNull(),
    metric: text('metric').notNull(),
    value: real('value').notNull(),
    date: text('date').notNull(),
  },
  (t) => [primaryKey({ columns: [t.accountId, t.id] })],
)

export const bossWins = sqliteTable(
  'boss_wins',
  {
    accountId: integer('account_id')
      .notNull()
      .references(() => accounts.id, { onDelete: 'cascade' }),
    week: integer('week').notNull(),
    metric: text('metric'),
    date: text('date').notNull(),
  },
  (t) => [primaryKey({ columns: [t.accountId, t.week] })],
)

export const bodyEntries = sqliteTable(
  'body_entries',
  {
    accountId: integer('account_id')
      .notNull()
      .references(() => accounts.id, { onDelete: 'cascade' }),
    type: text('type', { enum: ['weight', 'waist'] }).notNull(),
    date: text('date').notNull(),
    value: real('value').notNull(),
    /** 'health' when it came from a health import, so a later import may update it without asking. */
    source: text('source', { enum: ['manual', 'health'] })
      .notNull()
      .default('manual'),
  },
  (t) => [primaryKey({ columns: [t.accountId, t.type, t.date] })],
)

export const checkIns = sqliteTable(
  'check_ins',
  {
    accountId: integer('account_id')
      .notNull()
      .references(() => accounts.id, { onDelete: 'cascade' }),
    week: integer('week').notNull(),
    feel: text('feel', { enum: ['easy', 'right', 'hard'] }).notNull(),
    result: text('result', { enum: ['advance', 'repeat', 'pause'] }).notNull(),
    submittedOn: text('submitted_on').notNull(),
  },
  (t) => [primaryKey({ columns: [t.accountId, t.week] })],
)

/**
 * Each answer to the cookie and data policy, kept as a record of who agreed to which version and when.
 * A player's answers belong to the account. A demo visitor's answer belongs to their session and is
 * deleted with it, because the demo account is shared by everyone who tries it.
 */
export const consents = sqliteTable('consents', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  accountId: integer('account_id')
    .notNull()
    .references(() => accounts.id, { onDelete: 'cascade' }),
  sessionId: text('session_id').references(() => authSessions.id, { onDelete: 'cascade' }),
  decision: text('decision', { enum: ['accepted', 'declined'] }).notNull(),
  policyVersion: text('policy_version').notNull(),
  decidedAt: integer('decided_at', { mode: 'timestamp_ms' }).notNull(),
})

/** Daily steps and sleep from a health import. Shown on Progress only: they never affect XP. */
export const healthDays = sqliteTable(
  'health_days',
  {
    accountId: integer('account_id')
      .notNull()
      .references(() => accounts.id, { onDelete: 'cascade' }),
    date: text('date').notNull(),
    steps: integer('steps'),
    sleepMinutes: integer('sleep_minutes'),
  },
  (t) => [primaryKey({ columns: [t.accountId, t.date] })],
)

/**
 * Accountability partners, one way: the partner reviews the requester's missed workouts. The partial index
 * gives each requester at most one open invitation or partner, whatever arrives at the same moment.
 */
export const partnerLinks = sqliteTable(
  'partner_links',
  {
    id: text('id').primaryKey(),
    requesterId: integer('requester_id')
      .notNull()
      .references(() => accounts.id, { onDelete: 'cascade' }),
    partnerId: integer('partner_id')
      .notNull()
      .references(() => accounts.id, { onDelete: 'cascade' }),
    status: text('status', { enum: ['pending', 'active', 'declined', 'cancelled', 'ended'] }).notNull(),
    createdAt: integer('created_at', { mode: 'timestamp_ms' }).notNull(),
    respondedAt: integer('responded_at', { mode: 'timestamp_ms' }),
    endedAt: integer('ended_at', { mode: 'timestamp_ms' }),
  },
  (t) => [
    uniqueIndex('partner_links_one_open')
      .on(t.requesterId)
      .where(sql`status in ('pending', 'active')`),
    index('partner_links_partner').on(t.partnerId),
  ],
)

/** A partner's review of one missed workout. The reason and note stay on the session log. */
export const excuseReviews = sqliteTable(
  'excuse_reviews',
  {
    accountId: integer('account_id')
      .notNull()
      .references(() => accounts.id, { onDelete: 'cascade' }),
    sessionId: text('session_id').notNull(),
    id: text('id').notNull().unique(),
    linkId: text('link_id')
      .notNull()
      .references(() => partnerLinks.id, { onDelete: 'cascade' }),
    decision: text('decision', { enum: ['approved', 'declined'] }),
    round: integer('round').notNull().default(1),
    dueAt: integer('due_at', { mode: 'timestamp_ms' }).notNull(),
  },
  (t) => [primaryKey({ columns: [t.accountId, t.sessionId] }), index('excuse_reviews_link').on(t.linkId)],
)

export const notifications = sqliteTable(
  'notifications',
  {
    id: text('id').primaryKey(),
    accountId: integer('account_id')
      .notNull()
      .references(() => accounts.id, { onDelete: 'cascade' }),
    actorId: integer('actor_id')
      .notNull()
      .references(() => accounts.id, { onDelete: 'cascade' }),
    type: text('type').$type<NotificationType>().notNull(),
    /** What happened, once: a repeated tap cannot notify twice. */
    key: text('key').notNull().unique(),
    linkId: text('link_id')
      .notNull()
      .references(() => partnerLinks.id, { onDelete: 'cascade' }),
    sessionId: text('session_id'),
    createdAt: integer('created_at', { mode: 'timestamp_ms' }).notNull(),
    readAt: integer('read_at', { mode: 'timestamp_ms' }),
  },
  (t) => [index('notifications_account').on(t.accountId, t.createdAt)],
)
