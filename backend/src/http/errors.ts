import type { ErrorRequestHandler, RequestHandler } from 'express'
import { ZodError } from 'zod'
import type { ApiError } from '@project80/shared'

export class HttpError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
    readonly headers: Record<string, string> = {},
  ) {
    super(message)
  }
}

export const badRequest = (message: string) => new HttpError(400, 'bad_request', message)
export const notFound = (message = 'Not found') => new HttpError(404, 'not_found', message)
export const conflict = (message: string) => new HttpError(409, 'conflict', message)

export const notFoundHandler: RequestHandler = (_req, res) => {
  res.status(404).json({ error: { code: 'not_found', message: 'No such endpoint' } } satisfies ApiError)
}

export function errorHandler(log: (err: unknown) => void): ErrorRequestHandler {
  return (err: unknown, _req, res, _next) => {
    if (err instanceof ZodError) {
      const body: ApiError = {
        error: {
          code: 'invalid_input',
          message: 'Some fields are not valid',
          issues: err.issues.map((i) => ({ path: i.path.join('.'), message: i.message })),
        },
      }
      res.status(400).json(body)
      return
    }
    if (err instanceof HttpError) {
      res
        .set(err.headers)
        .status(err.status)
        .json({ error: { code: err.code, message: err.message } } satisfies ApiError)
      return
    }
    // express.json() raises these for malformed or oversized bodies.
    if (typeof err === 'object' && err !== null && 'type' in err) {
      const type = err.type
      if (type === 'entity.parse.failed') {
        res.status(400).json({
          error: { code: 'invalid_json', message: 'The request body is not valid JSON' },
        } satisfies ApiError)
        return
      }
      if (type === 'entity.too.large') {
        res
          .status(413)
          .json({ error: { code: 'too_large', message: 'The request body is too large' } } satisfies ApiError)
        return
      }
    }
    log(err)
    res.status(500).json({ error: { code: 'internal', message: 'Something went wrong' } } satisfies ApiError)
  }
}
