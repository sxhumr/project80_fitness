import { Router, type RequestHandler, type Response } from 'express'
import { z } from 'zod'
import { authed } from '../http/middleware.js'
import {
  emptyBody,
  inviteSchema,
  partnerReviewsSchema,
  readNotificationsSchema,
  reviewDecisionSchema,
} from '../http/schemas.js'
import type { AuthService } from '../services/auth.js'
import type { PartnersService } from '../services/partners.js'

const idParam = z.object({ id: z.uuid() })

/** Behind requireAuth and blockDemoWrites. Who may do what is decided in the service. */
export function partnersRoutes(auth: AuthService, partners: PartnersService): Router {
  const router = Router()
  const me = (res: Response) => authed(res).account

  /** An action on one invitation, partnership or review, sent with an empty body. */
  const action =
    (run: (res: Response, id: string) => Promise<void>): RequestHandler =>
    async (req, res) => {
      emptyBody.parse(req.body)
      await run(res, idParam.parse(req.params).id)
      res.status(204).end()
    }
  // Partners share data, so both sides must have accepted the current policy.
  const agreed = (res: Response) => auth.requireConsent(me(res), authed(res).sessionId)

  router.get('/partners', async (_req, res) => {
    res.json(await partners.overview(me(res)))
  })
  router.post('/partners/invitations', async (req, res) => {
    const { name } = inviteSchema.parse(req.body)
    await agreed(res)
    await partners.invite(me(res), name)
    res.status(204).end()
  })
  router.post(
    '/partners/invitations/:id/accept',
    action(async (res, id) => {
      await agreed(res)
      await partners.answer(me(res), id, true)
    }),
  )
  router.post(
    '/partners/invitations/:id/decline',
    action((res, id) => partners.answer(me(res), id, false)),
  )
  router.post(
    '/partners/invitations/:id/cancel',
    action((res, id) => partners.cancel(me(res), id)),
  )
  router.post(
    '/partners/:id/end',
    action((res, id) => partners.end(me(res), id)),
  )

  router.get('/reviews', async (_req, res) => {
    const checked = partnerReviewsSchema.safeParse(await partners.reviews(me(res)))
    // A plain Error, so an unexpected field is a server fault and is never sent.
    if (!checked.success) throw new Error('Reviews response failed its schema', { cause: checked.error })
    res.json(checked.data)
  })
  router.post('/reviews/:id/decision', async (req, res) => {
    await partners.decide(me(res), idParam.parse(req.params).id, reviewDecisionSchema.parse(req.body))
    res.status(204).end()
  })
  router.post(
    '/reviews/:id/second-look',
    action((res, id) => partners.askAgain(me(res), id)),
  )

  router.get('/notifications', async (_req, res) => {
    res.json(await partners.notifications(me(res)))
  })
  router.post('/notifications/read', async (req, res) => {
    await partners.markRead(me(res), readNotificationsSchema.parse(req.body).ids)
    res.status(204).end()
  })

  return router
}
