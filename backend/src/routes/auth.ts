import { Router, type CookieOptions, type Request, type Response } from 'express'
import type { ConsentResponse, Me } from '@project80/shared'
import { sessionCookieName } from '../http/cookies.js'
import { authed, requireAuth } from '../http/middleware.js'
import { changePasswordSchema, consentSchema, loginSchema } from '../http/schemas.js'
import type { AuthService, IssuedSession } from '../services/auth.js'

export function authRoutes(auth: AuthService, cookieSecure: boolean): Router {
  const router = Router()
  const name = sessionCookieName(cookieSecure)
  const cookie = (expires?: Date): CookieOptions => ({
    httpOnly: true,
    secure: cookieSecure,
    sameSite: 'strict',
    path: '/',
    ...(expires ? { expires } : {}),
  })
  const ip = (req: Request) => req.ip ?? 'unknown'
  const send = (res: Response, issued: IssuedSession) => {
    res.cookie(name, issued.token, cookie(issued.expiresAt)).json(issued.me satisfies Me)
  }

  router.post('/login', async (req, res) => {
    const { username, password } = loginSchema.parse(req.body)
    send(res, await auth.login(username, password, ip(req)))
  })

  router.post('/demo', async (req, res) => {
    send(res, await auth.startDemo(ip(req)))
  })

  router.post('/logout', requireAuth(auth, cookieSecure), async (_req, res) => {
    await auth.logout(authed(res).sessionId)
    res.clearCookie(name, cookie()).status(204).end()
  })

  router.get('/me', requireAuth(auth, cookieSecure), async (_req, res) => {
    const { account, sessionId } = authed(res)
    res.json(await auth.me(account, sessionId))
  })

  router.put('/password', requireAuth(auth, cookieSecure), async (req, res) => {
    send(res, await auth.changePassword(authed(res).account, changePasswordSchema.parse(req.body)))
  })

  // Allowed for demo sessions too: it records the visitor's own answer and touches no game data.
  router.post('/consent', requireAuth(auth, cookieSecure), async (req, res) => {
    const { decision, version } = consentSchema.parse(req.body)
    const { account, sessionId } = authed(res)
    const recorded = decision === 'accept' ? 'accepted' : 'declined'
    const { signedOut } = await auth.recordConsent(account, sessionId, recorded, version)
    if (signedOut) res.clearCookie(name, cookie())
    res.json({ decision: recorded, signedOut } satisfies ConsentResponse)
  })

  return router
}
