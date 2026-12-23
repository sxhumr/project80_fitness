import type { NextFunction, Request, RequestHandler, Response } from 'express'
import type { Me } from '@project80/shared'
import type { AuthService } from '../services/auth.js'
import { readCookie, sessionCookieName } from './cookies.js'
import { HttpError } from './errors.js'

export interface AuthedLocals {
  account: { id: number; username: string; role: Me['role'] }
  sessionId: string
}

/** Typed access to what requireAuth put on the response. */
export function authed(res: Response): AuthedLocals {
  const locals = res.locals as Partial<AuthedLocals>
  if (!locals.account || !locals.sessionId) throw new HttpError(401, 'unauthenticated', 'Sign in first')
  return { account: locals.account, sessionId: locals.sessionId }
}

export function requireAuth(auth: AuthService, cookieSecure: boolean): RequestHandler {
  return async (req: Request, res: Response, next: NextFunction) => {
    const token = readCookie(req.headers.cookie, sessionCookieName(cookieSecure))
    const found = token ? await auth.resolveSession(token) : null
    if (!found) {
      next(new HttpError(401, 'unauthenticated', 'Sign in first'))
      return
    }
    res.locals.account = found.account
    res.locals.sessionId = found.sessionId
    next()
  }
}

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS'])

/** The public demo can look at everything and change nothing. Enforced here, not by hiding buttons. */
export const blockDemoWrites: RequestHandler = (req, res, next) => {
  if (!SAFE_METHODS.has(req.method) && authed(res).account.role === 'demo') {
    next(new HttpError(403, 'read_only', 'The demo is read-only'))
    return
  }
  next()
}

const BODY_METHODS = new Set(['POST', 'PUT', 'PATCH'])

/**
 * Requests with a body must be JSON. A cross-site HTML form cannot send application/json (or DELETE)
 * without a CORS preflight, which this API never grants, so this backs up the SameSite=Strict cookie
 * against cross-site request forgery.
 */
export const requireJson: RequestHandler = (req, _res, next) => {
  if (BODY_METHODS.has(req.method) && !req.is('application/json')) {
    next(new HttpError(415, 'json_required', 'Send the request as application/json'))
    return
  }
  next()
}

/** API responses hold personal data, so no browser or proxy may cache them. */
export const noStore: RequestHandler = (_req, res, next) => {
  res.set('Cache-Control', 'no-store')
  next()
}
