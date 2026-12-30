/**
 * Puts one player on a plan and starts their 40 days again. Without --apply it only says what would happen.
 * Before it writes, the player's records are saved to backups/ in the repository root.
 *
 *   npm run plan:start -w @project80/backend -- <username> yoga --start 2027-01-04
 *   npm run plan:start -w @project80/backend -- <username> yoga --start 2027-01-04 --apply
 */
import { mkdirSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { parseArgs } from 'node:util'
import { campaignFor, isDateStr, localNow } from '@project80/shared'
import { loadConfig } from '../config.js'
import { createDb } from '../db/client.js'
import { authRepository } from '../repositories/auth.js'
import { gameRepository } from '../repositories/game.js'
import { gameService } from '../services/game.js'

const BACKUPS = fileURLToPath(new URL('../../../backups/', import.meta.url))

async function main(): Promise<void> {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: { start: { type: 'string' }, apply: { type: 'boolean', default: false } },
  })
  const [username, plan] = positionals
  if (!username || (plan !== 'yoga' && plan !== 'standard'))
    throw new Error('Usage: <username> <yoga|standard> [--start YYYY-MM-DD] [--apply]')
  if (plan === 'standard' && values.start) throw new Error('The standard plan has fixed dates')
  if (values.start !== undefined && !isDateStr(values.start)) throw new Error('--start must be YYYY-MM-DD')

  const config = loadConfig()
  const db = createDb(config.databaseUrl, config.databaseAuthToken)
  const account = await authRepository(db).findAccountByUsername(username)
  if (!account || account.role === 'demo') throw new Error(`There is no player called ${username}`)

  const repo = gameRepository(db, account.id)
  const game = gameService(repo, () => new Date())
  const { settings } = await repo.load()
  const { start, end } = campaignFor(plan, values.start ?? localNow(settings.timeZone).date)
  const backup = await game.backup()
  console.log(`${account.username}: ${plan} plan, day 1 on ${start}, day 40 on ${end}`)
  console.log('Records that are removed:')
  for (const [name, rows] of Object.entries(backup.data))
    if (Array.isArray(rows)) console.log(`  ${name}: ${rows.length}`)

  if (!values.apply) {
    console.log('Nothing was changed. Add --apply to do it.')
    return
  }
  mkdirSync(BACKUPS, { recursive: true })
  const file = `${BACKUPS}${account.username}-before-${plan}-${backup.exportedAt.replace(/[:.]/g, '-')}.json`
  writeFileSync(file, JSON.stringify(backup, null, 2), { mode: 0o600 })
  await game.startPlan(plan, start)
  console.log(`Done. The old records are in ${file}`)
}

try {
  await main()
} catch (err) {
  console.error(err instanceof Error ? err.message : err)
  process.exitCode = 1
}
