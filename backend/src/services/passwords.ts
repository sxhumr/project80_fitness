import { hash, verify } from '@node-rs/argon2'

/** Argon2id with the library defaults (19 MiB, 2 passes), which meet the OWASP minimum. */
export const hashPassword = (password: string) => hash(password)

export async function verifyPassword(passwordHash: string, password: string): Promise<boolean> {
  try {
    return await verify(passwordHash, password)
  } catch {
    return false
  }
}

export { MIN_PASSWORD_LENGTH } from '@project80/shared'
