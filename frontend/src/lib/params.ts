import type { Week } from '@project80/shared'

/** A route's :week as a campaign week, or null for anything else. */
export function parseWeek(value: string | undefined): Week | null {
  const n = Number(value)
  return Number.isInteger(n) && n >= 1 && n <= 6 ? (n as Week) : null
}
