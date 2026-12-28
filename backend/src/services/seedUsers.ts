import { isValidTimeZone } from '@project80/shared'
import { z } from 'zod'
import type { AuthRepository } from '../repositories/auth.js'
import { USERNAME, displayName, nameKey } from './names.js'
import { MIN_PASSWORD_LENGTH, hashPassword } from './passwords.js'

const seedFile = z
  .array(
    z.strictObject({
      username: z
        .string()
        .regex(USERNAME, 'Use 3 to 64 letters, digits, dots, dashes or underscores')
        .refine((u) => nameKey(u) !== 'demo', '"demo" is reserved'),
      password: z.string().min(MIN_PASSWORD_LENGTH).max(256),
      timeZone: z.string().refine(isValidTimeZone, 'Unknown time zone'),
      displayName: displayName.optional(),
    }),
  )
  .min(1)

/**
 * Creates the player accounts in a seed file. The whole file is checked first and written in one
 * transaction. Usernames that already exist are skipped untouched, so it is safe to run again. Nobody is put
 * on the leaderboard: each person turns that on for themselves.
 */
export async function seedUsers(
  repo: AuthRepository,
  input: unknown,
): Promise<{ created: string[]; skipped: string[] }> {
  const users = seedFile.parse(input)
  const existing = await repo.listNames()
  const usernames = new Set(existing.map((a) => nameKey(a.username)))
  const taken = new Set(existing.flatMap((a) => a.displayNameKey ?? []))

  const inFile = new Set<string>()
  for (const { username } of users) {
    if (inFile.has(nameKey(username))) throw new Error(`${username} is in the file twice`)
    inFile.add(nameKey(username))
  }

  const fresh = users.filter((u) => !usernames.has(nameKey(u.username)))
  for (const u of fresh) {
    if (u.displayName === undefined) continue
    const key = nameKey(u.displayName)
    if (key === nameKey(u.username))
      throw new Error(`${u.username}: the display name must not be the username`)
    if (taken.has(key)) throw new Error(`${u.username}: the display name is already taken`)
    taken.add(key)
  }

  const players = await Promise.all(
    fresh.map(async (u) => ({
      username: u.username,
      passwordHash: await hashPassword(u.password),
      timeZone: u.timeZone,
      displayName: u.displayName ?? null,
      displayNameKey: u.displayName === undefined ? null : nameKey(u.displayName),
    })),
  )
  if (players.length > 0) await repo.createPlayers(players)
  return {
    created: fresh.map((u) => u.username),
    skipped: users.filter((u) => !fresh.includes(u)).map((u) => u.username),
  }
}
