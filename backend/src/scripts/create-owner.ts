/**
 * Creates the single owner account, or resets its password. Players come from users:seed; there is no sign-up endpoint.
 * Prompts for the username and password, or reads OWNER_USERNAME and OWNER_PASSWORD when both are set.
 */
import { isValidTimeZone } from '@project80/shared'
import { createDb } from '../db/client.js'
import { loadConfig } from '../config.js'
import { authRepository } from '../repositories/auth.js'
import { USERNAME } from '../services/names.js'
import { MIN_PASSWORD_LENGTH, hashPassword } from '../services/passwords.js'
import { ask, askHidden } from './prompt.js'

const config = loadConfig()
const repo = authRepository(createDb(config.databaseUrl, config.databaseAuthToken))

const fromEnv = process.env.OWNER_USERNAME && process.env.OWNER_PASSWORD
const username = fromEnv ? (process.env.OWNER_USERNAME ?? '') : await ask('Username: ')
const password = fromEnv ? (process.env.OWNER_PASSWORD ?? '') : await askHidden('Password: ')

if (!USERNAME.test(username)) {
  console.error('Use 3 to 64 letters, digits, dots, dashes or underscores for the username.')
  process.exit(1)
}
if (password.length < MIN_PASSWORD_LENGTH) {
  console.error(`Use a password of at least ${MIN_PASSWORD_LENGTH} characters.`)
  process.exit(1)
}

const passwordHash = await hashPassword(password)
const owner = await repo.findAccountByRole('owner')
if (owner) {
  await repo.setPassword(owner.id, passwordHash)
  await repo.deleteSessionsFor(owner.id)
  console.log(`Password reset for ${owner.username}. Every signed-in device is signed out.`)
} else {
  const local = Intl.DateTimeFormat().resolvedOptions().timeZone
  const timeZone = isValidTimeZone(local) ? local : 'UTC'
  await repo.createAccount({ username, passwordHash, role: 'owner', timeZone })
  console.log(`Owner ${username} created, using time zone ${timeZone}. Change it in Settings.`)
}
