import type { DateStr, MissReason } from './types.js'

/** How long a partner has to answer. After that an excuse closes at R0. */
export const REVIEW_DAYS = 3
export const EXCUSE_NOTE_MAX = 200
/** After a decline, the same person cannot be invited again for this long. */
export const INVITE_AGAIN_DAYS = 7
/** Invitations one person may send in 24 hours. */
export const INVITES_PER_DAY = 5

export type ReviewDecision = 'approved' | 'declined'
/** "unreviewed": the partner did not answer in time, or the partnership ended first. */
export type ExcuseState = 'waiting' | ReviewDecision | 'unreviewed'

export interface ExcuseStatus {
  id: string
  state: ExcuseState
  /** 1 for the first look, 2 for the second and final one. */
  round: number
  canAskAgain: boolean
}

/** Works out where an excuse stands now, so an expired one needs no background job to close it. */
export function excuseStatus(
  review: { id: string; decision: ReviewDecision | null; round: number; dueAt: Date; partnered: boolean },
  now: Date,
): ExcuseStatus {
  const open = review.partnered && now < review.dueAt
  return {
    id: review.id,
    state: review.decision ?? (open ? 'waiting' : 'unreviewed'),
    round: review.round,
    canAskAgain: review.decision === 'declined' && review.round === 1 && review.partnered,
  }
}

/** What a partner sees about a missed workout, and nothing else. */
export interface ReviewItem {
  id: string
  round: number
  name: string
  workout: string
  date: DateStr
  reason: MissReason
  note: string | null
}

export interface PartnerLink {
  id: string
  name: string
}

export interface PartnersData {
  /** The person who reviews my missed workouts. */
  partner: PartnerLink | null
  /** My invitation that has not been answered yet. */
  invited: PartnerLink | null
  /** Invitations to me. */
  invitations: PartnerLink[]
  /** The people whose missed workouts I review. */
  reviewing: PartnerLink[]
}

export type NotificationType =
  | 'invitation'
  | 'invitation-accepted'
  | 'invitation-declined'
  | 'excuses-to-review'
  | 'second-look'
  | 'excuse-approved'
  | 'excuse-declined'
  | 'excuse-unreviewed'

export interface NotificationItem {
  id: string
  type: NotificationType
  /** The other person's display name. */
  name: string
  /** For results: the workout, and the week whose check-in shows it. */
  workout: string | null
  week: number | null
  /** Set while an invitation can still be answered. */
  invitationId: string | null
  createdAt: string
  read: boolean
}

export interface NotificationsData {
  unread: number
  items: NotificationItem[]
}

export interface InviteRequest {
  name: string
}
export interface ReviewDecisionRequest {
  decision: ReviewDecision
  /** Which look this answers, so a late tap on the first cannot settle the second. */
  round: number
}
export interface ReadNotificationsRequest {
  ids: string[]
}
