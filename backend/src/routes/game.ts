import { Router, type Response } from 'express'
import { z } from 'zod'
import { badRequest } from '../http/errors.js'
import {
  BODY_RANGE,
  backupSchema,
  baselineSchema,
  bodyParams,
  bodyValue,
  bossAttemptSchema,
  checkInSchema,
  dateStr,
  importApplySchema,
  importRequestSchema,
  logSessionSchema,
  settingsSchema,
  walkSchema,
  week,
} from '../http/schemas.js'
import type { GameService } from '../services/game.js'

const idParam = z.object({ id: z.string().regex(/^w[1-6]-[a-zA-Z]+$/, 'Unknown session id') })
const weekParam = z.object({ week })
const dateParam = z.object({ date: dateStr })

/** Every route here sits behind requireAuth and blockDemoWrites, and only ever sees its own account. */
export function gameRoutes(serviceFor: (res: Response) => GameService): Router {
  const router = Router()
  const svc = (res: Response) => serviceFor(res)

  router.get('/state', async (_req, res) => {
    res.json(await svc(res).state())
  })

  router.get('/sessions/:id', async (req, res) => {
    res.json(await svc(res).session(idParam.parse(req.params).id))
  })
  router.put('/sessions/:id/log', async (req, res) => {
    res.json(await svc(res).logSession(idParam.parse(req.params).id, logSessionSchema.parse(req.body)))
  })
  router.delete('/sessions/:id/log', async (req, res) => {
    res.json(await svc(res).undoLog(idParam.parse(req.params).id))
  })

  router.put('/baseline', async (req, res) => {
    res.json(await svc(res).saveBaseline(baselineSchema.parse(req.body)))
  })

  router.put('/body/:type/:date', async (req, res) => {
    const { type, date } = bodyParams.parse(req.params)
    const { value } = bodyValue.parse(req.body)
    const range = BODY_RANGE[type].safeParse(value)
    if (!range.success) throw badRequest(`That ${type} is outside the range the app accepts`)
    res.json(await svc(res).putBody(type, date, range.data))
  })
  router.delete('/body/:type/:date', async (req, res) => {
    const { type, date } = bodyParams.parse(req.params)
    res.json(await svc(res).deleteBody(type, date))
  })

  router.put('/walks/:date', async (req, res) => {
    res.json(await svc(res).putWalk(dateParam.parse(req.params).date, walkSchema.parse(req.body).minutes))
  })
  router.delete('/walks/:date', async (req, res) => {
    res.json(await svc(res).deleteWalk(dateParam.parse(req.params).date))
  })

  router.get('/bosses/:week', async (req, res) => {
    res.json(await svc(res).boss(weekParam.parse(req.params).week))
  })
  router.post('/bosses/:week', async (req, res) => {
    const { date, attempt } = bossAttemptSchema.parse(req.body)
    res.json(await svc(res).fightBoss(weekParam.parse(req.params).week, date, attempt))
  })
  router.delete('/bosses/:week', async (req, res) => {
    res.json(await svc(res).undoBoss(weekParam.parse(req.params).week))
  })

  router.get('/check-ins/:week', async (req, res) => {
    res.json(await svc(res).checkIn(weekParam.parse(req.params).week))
  })
  router.post('/check-ins/:week', async (req, res) => {
    res.json(await svc(res).submitCheckIn(weekParam.parse(req.params).week, checkInSchema.parse(req.body)))
  })
  router.delete('/check-ins/:week', async (req, res) => {
    res.json(await svc(res).undoCheckIn(weekParam.parse(req.params).week))
  })

  router.get('/progress', async (_req, res) => {
    res.json(await svc(res).progress())
  })
  router.get('/badges', async (_req, res) => {
    res.json(await svc(res).badges())
  })

  router.get('/settings', async (_req, res) => {
    res.json(await svc(res).settings())
  })
  router.put('/settings', async (req, res) => {
    res.json(await svc(res).saveSettings(settingsSchema.parse(req.body)))
  })

  router.post('/import/preview', async (req, res) => {
    res.json(await svc(res).importPreview(importRequestSchema.parse(req.body)))
  })
  router.post('/import/apply', async (req, res) => {
    res.json(await svc(res).importApply(importApplySchema.parse(req.body)))
  })

  router.get('/backup', async (_req, res) => {
    const backup = await svc(res).backup()
    res.attachment(`project80-backup-${backup.exportedAt.slice(0, 10)}.json`).json(backup)
  })
  router.post('/restore', async (req, res) => {
    res.json(await svc(res).restore(backupSchema.parse(req.body)))
  })

  return router
}
