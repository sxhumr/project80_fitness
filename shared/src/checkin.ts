import { STANDARD } from './plan.js'
import type { Campaign, DateStr, MissReason, ScheduledSession, SessionLog, Week } from './types.js'
import { weekRange } from './weeks.js'

export const MISS_REASONS: Record<MissReason, { label: string; pot: string; next: string }> = {
  bored: { label: 'Got bored', pot: 'R100', next: 'The next one moves outdoors or swaps one exercise.' },
  time: { label: 'Ran out of time', pot: 'R100', next: 'Next week offers a 15-minute version.' },
  sore: { label: 'Too sore', pot: 'Partner decides', next: 'Next week drops to two sets or rounds.' },
  ill: { label: 'Ill or injured', pot: 'R0', next: 'Training pauses. Resume when you are well.' },
  circumstances: { label: 'Genuine circumstances', pot: 'R0', next: 'Rescheduled, no penalty.' },
}

/** The check-in opens on the evening of the week's last day. The hour is an assumption. */
export const CHECK_IN_HOUR = 17

export function checkInOpensOn(week: Week, campaign: Campaign = STANDARD): DateStr {
  return weekRange(week, campaign).end
}

export function isCheckInOpen(
  week: Week,
  now: { date: DateStr; hour: number },
  campaign: Campaign = STANDARD,
): boolean {
  const opens = checkInOpensOn(week, campaign)
  return now.date > opens || (now.date === opens && now.hour >= CHECK_IN_HOUR)
}

/** Sessions in the week with no "done" log. Each one gets a reason at the check-in. */
export function unfinishedSessions(
  week: Week,
  logs: SessionLog[],
  campaign: Campaign = STANDARD,
): ScheduledSession[] {
  const done = new Set(logs.filter((l) => l.status === 'done').map((l) => l.id))
  return campaign.schedule.filter((s) => s.week === week && !done.has(s.id))
}

export const CHECK_IN_RESULT_TEXT = {
  advance: { title: 'Level up', why: 'A solid week. Next week moves up one training level.' },
  repeat: {
    title: 'Repeat the level',
    why: 'Next week stays at this level. Your XP and rank stay as they are.',
  },
  pause: {
    title: 'Pause, then repeat',
    why: 'Rest until you are well, then repeat this level. Nothing is lost.',
  },
} as const
