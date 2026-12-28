/**
 * Creates player accounts from a JSON file, users.seed.json unless a path is given. The file holds real
 * passwords, so it is git-ignored: copy users.seed.example.json to start.
 *
 *   npm run users:seed -w @project80/backend
 *   npm run users:seed -w @project80/backend -- path/to/file.json
 *   npm run users:seed -w @project80/backend -- --reset-password <username>
 */
import { readFileSync } from 'node:fs'
import { ZodError, z } from 'zod'
import { loadConfig } from '../config.js'
import { createDb } from '../db/client.js'
import { authRepository } from '../repositories/auth.js'
import { MIN_PASSWORD_LENGTH, hashPassword } from '../services/passwords.js'
import { seedUsers } from '../services/seedUsers.js'
import { askHidden } from './prompt.js'

const config = loadConfig()
const repo = authRepository(createDb(config.databaseUrl, config.databaseAuthToken))

async function resetPassword(username: string | undefined): Promise<void> {
  if (!username) throw new Error('Give the username: --reset-password <username>')
  const account = await repo.findAccountByUsername(username)
  if (!account || account.role === 'demo') throw new Error(`There is no player called ${username}`)
  const password = await askHidden('New password: ')
  if (password.length < MIN_PASSWORD_LENGTH)
    throw new Error(`Use a password of at least ${MIN_PASSWORD_LENGTH} characters.`)
  await repo.setPassword(account.id, await hashPassword(password))
  await repo.deleteSessionsFor(account.id)
  console.log(`Password reset for ${account.username}. Every signed-in device is signed out.`)
}

async function seed(path = 'users.seed.json'): Promise<void> {
  const { created, skipped } = await seedUsers(repo, JSON.parse(readFileSync(path, 'utf8')))
  console.log(`Created ${created.length}: ${created.join(', ') || 'none'}`)
  if (skipped.length) console.log(`Already there, left as they are: ${skipped.join(', ')}`)
}

const [first, second] = process.argv.slice(2)
try {
  await (first === '--reset-password' ? resetPassword(second) : seed(first))
} catch (err) {
  console.error(err instanceof ZodError ? z.prettifyError(err) : err instanceof Error ? err.message : err)
  process.exitCode = 1
}
