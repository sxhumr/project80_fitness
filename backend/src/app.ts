import express, { type Express } from 'express'
import helmet from 'helmet'
import type { Config } from './config.js'
import type { Db } from './db/client.js'
import { errorHandler, notFoundHandler } from './http/errors.js'
import { authed, blockDemoWrites, noStore, requireAuth, requireJson } from './http/middleware.js'
import { authRepository } from './repositories/auth.js'
import { gameRepository } from './repositories/game.js'
import { leaderboardRepository } from './repositories/leaderboard.js'
import { partnersRepository } from './repositories/partners.js'
import { authRoutes } from './routes/auth.js'
import { gameRoutes } from './routes/game.js'
import { leaderboardRoutes } from './routes/leaderboard.js'
import { partnersRoutes } from './routes/partners.js'
import { authService } from './services/auth.js'
import { gameService } from './services/game.js'
import { leaderboardService } from './services/leaderboard.js'
import { partnersService } from './services/partners.js'

export interface AppDeps {
  db: Db
  config: Pick<Config, 'cookieSecure' | 'trustProxy'>
  /** Injected so tests can fix the date. */
  now?: () => Date
  log?: (err: unknown) => void
}

/**
 * Builds the Express app without listening, so the same app runs under `npm run dev`, in tests and as a
 * Vercel function. It keeps nothing in memory between requests: sessions and rate limits live in the database.
 */
export function createApp({ db, config, now = () => new Date(), log = console.error }: AppDeps): Express {
  const app = express()
  app.disable('x-powered-by')
  app.set('trust proxy', config.trustProxy)
  app.use(helmet())
  app.use(express.json({ limit: '1mb' }))

  const auth = authService(authRepository(db), now)

  const api = express.Router()
  api.use(noStore)
  api.get('/health', (_req, res) => {
    res.json({ ok: true })
  })
  api.use(requireJson)
  api.use('/auth', authRoutes(auth, config.cookieSecure))
  api.use(requireAuth(auth, config.cookieSecure), blockDemoWrites)
  const leaderboard = leaderboardService(leaderboardRepository(db, now), (id) => gameRepository(db, id, now))
  api.use(leaderboardRoutes(auth, leaderboard))
  api.use(partnersRoutes(auth, partnersService(partnersRepository(db), now)))
  api.use(gameRoutes((res) => gameService(gameRepository(db, authed(res).account.id, now), now)))

  app.use('/api', api)
  app.use(notFoundHandler)
  app.use(errorHandler(log))
  return app
}
