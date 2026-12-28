import { z } from 'zod'

export const USERNAME = /^[a-zA-Z0-9._-]{3,64}$/

/** Folds a name for comparison: "Sam", "sam" and the full-width "Ｓａｍ" are the same name. */
export const nameKey = (name: string) => name.normalize('NFKC').toLowerCase()

/** A leaderboard name. No "@", so nobody publishes an email address by mistake. */
export const displayName = z
  .string()
  .transform((s) => s.normalize('NFKC').trim().replace(/ +/g, ' '))
  .pipe(
    z
      .string()
      .min(2, 'Use at least 2 characters')
      .max(30, 'Use at most 30 characters')
      .regex(/^[\p{L}\p{M}\p{N} ._'-]+$/u, "Use letters, numbers, spaces and . _ ' - only"),
  )
