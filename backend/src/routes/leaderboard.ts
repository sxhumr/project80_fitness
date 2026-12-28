import { Router, type Request } from 'express'
import type { Me } from '@project80/shared'
import { badRequest } from '../http/errors.js'
import { authed } from '../http/middleware.js'
import { leaderboardSchema, profileSchema } from '../http/schemas.js'
import type { AuthService } from '../services/auth.js'
import type { LeaderboardService } from '../services/leaderboard.js'

const hasBody = (req: Request) =>
  req.headers['transfer-encoding'] !== undefined || Number(req.headers['content-length'] ?? 0) > 0

/** Behind requireAuth and blockDemoWrites, like the game routes. */
export function leaderboardRoutes(auth: AuthService, leaderboard: LeaderboardService): Router {
  const router = Router()

  router.get('/leaderboard', async (req, res) => {
    res.set('Cache-Control', 'private, no-store')
    if (Object.keys(req.query).length > 0 || hasBody(req))
      throw badRequest('The leaderboard takes no parameters')
    const checked = leaderboardSchema.safeParse(await leaderboard.rows(authed(res).account))
    // A plain Error, so a bad row is a server fault (500) and not reported as invalid input.
    if (!checked.success) throw new Error('Leaderboard response failed its schema', { cause: checked.error })
    res.json(checked.data)
  })

  router.put('/profile', async (req, res) => {
    const { account, sessionId } = authed(res)
    res.json((await auth.saveProfile(account, sessionId, profileSchema.parse(req.body))) satisfies Me)
  })

  return router
}
