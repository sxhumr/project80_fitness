import { looksLikeApple } from './apple.js'
import type { HealthProvider } from './types.js'

/**
 * Works out which app made a file from its opening text, not its name: Apple translates the file name on
 * non-English phones. Only Apple Health is supported so far; Samsung Health and Google come next.
 */
export function detectProvider(head: string): HealthProvider | null {
  const text = head.replace(/^\uFEFF/, '')
  if (looksLikeApple(text)) return 'apple'
  return null
}
