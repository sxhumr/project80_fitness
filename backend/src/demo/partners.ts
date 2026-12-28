/** The demo's partner, reviews and notifications: all made up, and no real account is read for them. */
import type { NotificationsData, PartnersData, ReviewItem } from '@project80/shared'

export const DEMO_PARTNERS: PartnersData = {
  partner: { id: 'demo-partner', name: 'Early Bird' },
  invited: null,
  invitations: [],
  reviewing: [{ id: 'demo-reviewing', name: 'Slow Burn' }],
}

export const DEMO_REVIEWS: ReviewItem[] = [
  {
    id: 'demo-review',
    round: 1,
    name: 'Slow Burn',
    workout: 'Home workout',
    date: '2027-01-08',
    reason: 'time',
    note: 'Late meeting, then load shedding.',
  },
]

export const DEMO_NOTIFICATIONS: NotificationsData = {
  unread: 1,
  items: [
    {
      id: 'demo-1',
      type: 'excuses-to-review',
      name: 'Slow Burn',
      workout: null,
      week: 3,
      invitationId: null,
      createdAt: '2027-01-12T17:30:00.000Z',
      read: false,
    },
    {
      id: 'demo-2',
      type: 'invitation-accepted',
      name: 'Early Bird',
      workout: null,
      week: null,
      invitationId: null,
      createdAt: '2027-01-06T08:00:00.000Z',
      read: true,
    },
  ],
}
