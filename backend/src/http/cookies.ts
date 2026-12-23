/** Reads one cookie from a Cookie header without pulling in a parser for a single value. */
export function readCookie(header: string | undefined, name: string): string | undefined {
  if (!header) return undefined
  for (const part of header.split(';')) {
    const eq = part.indexOf('=')
    if (eq === -1) continue
    if (part.slice(0, eq).trim() === name) {
      try {
        return decodeURIComponent(part.slice(eq + 1).trim())
      } catch {
        return undefined
      }
    }
  }
  return undefined
}

/**
 * In production the cookie uses the __Host- prefix, which browsers only accept with Secure, Path=/ and no
 * Domain, so it can never leak to another subdomain. Plain HTTP on a phone during development cannot
 * use Secure cookies, so there it has a plain name.
 */
export const sessionCookieName = (secure: boolean) => (secure ? '__Host-p80_session' : 'p80_session')
