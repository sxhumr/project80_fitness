/**
 * Accountability partners. Every action checks who is asking against the stored link, and repeating one that
 * already worked is answered as a success without doing it twice.
 */
import {
  INVITES_PER_DAY,
  INVITE_AGAIN_DAYS,
  KIND_LABEL,
  REVIEW_DAYS,
  parseSessionId,
  type NotificationsData,
  type PartnersData,
  type ReviewDecisionRequest,
  type ReviewItem,
} from '@project80/shared'
import { DEMO_NOTIFICATIONS, DEMO_PARTNERS, DEMO_REVIEWS } from '../demo/partners.js'
import { HttpError, badRequest, conflict, notFound } from '../http/errors.js'
import type { PartnersRepository } from '../repositories/partners.js'
import type { SessionAccount } from './auth.js'
import { nameKey } from './names.js'

const DAY = 86_400_000
const SHOWN = 30
const FALLBACK_NAME = 'Another player'

const workoutTitle = (sessionId: string | null) => {
  const s = sessionId === null ? undefined : parseSessionId(sessionId)
  return s ? { title: KIND_LABEL[s.kind], week: s.week } : null
}
const invitationKey = (linkId: string) => `invitation:${linkId}`

export function partnersService(repo: PartnersRepository, now: () => Date) {
  const ago = (days: number) => new Date(now().getTime() - days * DAY)

  async function linkFor(id: string, me: SessionAccount) {
    const link = await repo.findLink(id, me.id)
    if (!link) throw notFound('No such invitation or partnership')
    return link
  }

  return {
    async overview(me: SessionAccount): Promise<PartnersData> {
      if (me.role === 'demo') return DEMO_PARTNERS
      const links = (await repo.openLinks(me.id)).map((l) => ({
        mine: l.requesterId === me.id,
        active: l.status === 'active',
        person: { id: l.id, name: l.name ?? FALLBACK_NAME },
      }))
      const pick = (mine: boolean, active: boolean) =>
        links.filter((l) => l.mine === mine && l.active === active).map((l) => l.person)
      return {
        partner: pick(true, true)[0] ?? null,
        invited: pick(true, false)[0] ?? null,
        invitations: pick(false, false),
        reviewing: pick(false, true),
      }
    },

    async invite(me: SessionAccount, name: string): Promise<void> {
      if (me.displayName === null) throw badRequest('Choose a display name in Settings first')
      const person = await repo.findVisible(nameKey(name.trim()))
      if (!person) throw notFound('That player is not on the leaderboard')
      if (person.id === me.id) throw badRequest('You cannot be your own accountability partner')

      const open = (await repo.openLinks(me.id)).find((l) => l.requesterId === me.id)
      if (open?.partnerId === person.id) return
      if (open?.status === 'active')
        throw conflict('End your current partnership before you invite someone else')
      if (open) throw conflict('You already have an invitation waiting. Cancel it first.')

      const declined = await repo.declinedSince(me.id, person.id, ago(INVITE_AGAIN_DAYS))
      if (declined) {
        const days = Math.ceil((declined.getTime() + INVITE_AGAIN_DAYS * DAY - now().getTime()) / DAY)
        throw conflict(`You can invite them again in ${days} ${days === 1 ? 'day' : 'days'}`)
      }
      if ((await repo.invitationsSince(me.id, ago(1))) >= INVITES_PER_DAY)
        throw new HttpError(429, 'rate_limited', 'That is enough invitations for today. Try again tomorrow.')

      const at = now()
      const linkId = await repo.invite(me.id, person.id, at)
      // Null: a second tap got there first, so its invitation is the one that counts.
      if (linkId)
        await repo.notify({
          accountId: person.id,
          actorId: me.id,
          type: 'invitation',
          key: invitationKey(linkId),
          linkId,
          createdAt: at,
        })
    },

    async answer(me: SessionAccount, id: string, accept: boolean): Promise<void> {
      if (accept && me.displayName === null) throw badRequest('Choose a display name in Settings first')
      const status = accept ? 'active' : 'declined'
      await repo.answer(id, me.id, status, now())
      const link = await linkFor(id, me)
      if (link.partnerId !== me.id) throw notFound('No such invitation or partnership')
      if (link.status !== status) throw conflict('This invitation is no longer open')
      await repo.notify({
        accountId: link.requesterId,
        actorId: me.id,
        type: accept ? 'invitation-accepted' : 'invitation-declined',
        key: `invitation-answered:${id}`,
        linkId: id,
        createdAt: now(),
      })
    },

    async cancel(me: SessionAccount, id: string): Promise<void> {
      await repo.cancel(id, me.id)
      const link = await linkFor(id, me)
      if (link.requesterId !== me.id) throw notFound('No such invitation or partnership')
      if (link.status !== 'cancelled') throw conflict('This invitation has already been answered')
      await repo.forgetNotification(invitationKey(id))
    },

    async end(me: SessionAccount, id: string): Promise<void> {
      await repo.end(id, me.id, now())
      if ((await linkFor(id, me)).status !== 'ended') throw conflict('This partnership is not active')
    },

    async reviews(me: SessionAccount): Promise<ReviewItem[]> {
      if (me.role === 'demo') return DEMO_REVIEWS
      return (await repo.waitingFor(me.id, now())).flatMap((v) =>
        v.reason === null
          ? []
          : {
              id: v.id,
              round: v.round,
              name: v.name ?? FALLBACK_NAME,
              workout: workoutTitle(v.sessionId)?.title ?? 'Workout',
              date: v.date,
              reason: v.reason,
              note: v.note,
            },
      )
    },

    async decide(me: SessionAccount, id: string, { decision, round }: ReviewDecisionRequest): Promise<void> {
      await repo.decide(id, me.id, round, decision, now())
      const review = await repo.findReview(id, me.id)
      // The person it is about can find the review too, but only the partner may decide it.
      if (review?.partnerId !== me.id) throw notFound('No such review')
      if (review.round !== round || review.decision !== decision)
        throw conflict('This one has already been answered or has closed')
      await repo.notify({
        accountId: review.accountId,
        actorId: me.id,
        type: decision === 'approved' ? 'excuse-approved' : 'excuse-declined',
        key: `excuse-decided:${id}:${round}`,
        linkId: review.linkId,
        sessionId: review.sessionId,
        createdAt: now(),
      })
    },

    async askAgain(me: SessionAccount, id: string): Promise<void> {
      const asked = await repo.askAgain(id, me.id, new Date(now().getTime() + REVIEW_DAYS * DAY))
      const review = await repo.findReview(id, me.id)
      if (review?.accountId !== me.id) throw notFound('No such review')
      if (!asked && review.round !== 2) throw conflict('This one cannot be looked at again')
      await repo.notify({
        accountId: review.partnerId,
        actorId: me.id,
        type: 'second-look',
        key: `second-look:${id}`,
        linkId: review.linkId,
        sessionId: review.sessionId,
        createdAt: now(),
      })
    },

    async notifications(me: SessionAccount): Promise<NotificationsData> {
      if (me.role === 'demo') return DEMO_NOTIFICATIONS
      for (const lapse of await repo.untoldLapses(me.id, now())) {
        const { dueAt, endedAt } = lapse
        await repo.notify({
          accountId: me.id,
          actorId: lapse.partnerId,
          type: 'excuse-unreviewed',
          key: `excuse-unreviewed:${lapse.id}:${lapse.round}`,
          linkId: lapse.linkId,
          sessionId: lapse.sessionId,
          createdAt: endedAt && endedAt < dueAt ? endedAt : dueAt,
        })
      }
      const items = (await repo.listNotifications(me.id, SHOWN)).map((n) => {
        // The check-in's own key ends in its week; results carry their workout.
        const week = /:w([1-6])$/.exec(n.key)?.[1]
        const workout = workoutTitle(n.sessionId)
        return {
          id: n.id,
          type: n.type,
          name: n.name ?? FALLBACK_NAME,
          workout: workout?.title ?? null,
          week: workout?.week ?? (week ? Number(week) : null),
          invitationId: n.type === 'invitation' && n.link === 'pending' ? n.linkId : null,
          createdAt: n.createdAt.toISOString(),
          read: n.readAt !== null,
        }
      })
      return { unread: items.filter((n) => !n.read).length, items }
    },

    async markRead(me: SessionAccount, ids: string[]): Promise<void> {
      await repo.markRead(me.id, ids, now())
    },
  }
}

export type PartnersService = ReturnType<typeof partnersService>
