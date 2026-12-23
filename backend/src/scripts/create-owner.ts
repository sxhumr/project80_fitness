/**
 * Creates the single owner account, or resets its password. There is no sign-up endpoint.
 * Prompts for the username and password, or reads OWNER_USERNAME and OWNER_PASSWORD when both are set.
 */
import { createInterface } from 'node:readline/promises'
import { stdin, stdout } from 'node:process'
import { isValidTimeZone } from '@project80/shared'
import { createDb } from '../db/client.js'
import { loadConfig } from '../config.js'
import { authRepository } from '../repositories/auth.js'
import { MIN_PASSWORD_LENGTH, hashPassword } from '../services/passwords.js'

async function ask(question: string): Promise<string> {
  const rl = createInterface({ input: stdin, output: stdout })
  const answer = await rl.question(question)
  rl.close()
  return answer.trim()
}

/** Reads a line without echoing it. Falls back to a visible prompt when stdin is not a terminal. */
function askHidden(question: string): Promise<string> {
  if (!stdin.isTTY) return ask(question)
  stdout.write(question)
  stdin.setRawMode(true)
  stdin.resume()
  stdin.setEncoding('utf8')
  return new Promise((resolve) => {
    let value = ''
    const onData = (chunk: string) => {
      for (const ch of chunk) {
        if (ch === '\r' || ch === '\n') {
          stdin.setRawMode(false)
          stdin.pause()
          stdin.off('data', onData)
          stdout.write('\n')
          resolve(value)
          return
        }
        if (ch === '\u0003') process.exit(130)
        value = ch === '\u007f' ? value.slice(0, -1) : value + ch
      }
    }
    stdin.on('data', onData)
  })
}

const config = loadConfig()
const repo = authRepository(createDb(config.databaseUrl, config.databaseAuthToken))

const fromEnv = process.env.OWNER_USERNAME && process.env.OWNER_PASSWORD
const username = fromEnv ? (process.env.OWNER_USERNAME ?? '') : await ask('Username: ')
const password = fromEnv ? (process.env.OWNER_PASSWORD ?? '') : await askHidden('Password: ')

if (!/^[a-zA-Z0-9._-]{3,64}$/.test(username)) {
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
