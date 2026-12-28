import { z } from 'zod'

const boolFromEnv = z
  .enum(['true', 'false', ''])
  .optional()
  .transform((v) => (v === 'true' ? true : v === 'false' ? false : undefined))

const EnvSchema = z.object({
  NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
  DATABASE_URL: z.string().min(1).default('file:./data/project80.db'),
  DATABASE_AUTH_TOKEN: z.string().optional(),
  PORT: z.coerce.number().int().min(1).max(65_535).default(8080),
  HOST: z.string().default('127.0.0.1'),
  TRUST_PROXY: boolFromEnv,
  COOKIE_SECURE: boolFromEnv,
})

export interface Config {
  env: 'development' | 'production' | 'test'
  databaseUrl: string
  databaseAuthToken: string | undefined
  port: number
  host: string
  trustProxy: boolean
  cookieSecure: boolean
}

/** libsql:// uses TLS unless the URL switches it off with ?tls=0. */
function isEncryptedDatabaseUrl(value: string): boolean {
  const url = URL.canParse(value) ? new URL(value) : null
  return (
    url !== null &&
    ['libsql:', 'https:', 'wss:'].includes(url.protocol) &&
    !['0', 'false'].includes(url.searchParams.get('tls') ?? '')
  )
}

export function loadConfig(env: NodeJS.ProcessEnv = process.env): Config {
  const parsed = EnvSchema.parse(env)
  const production = parsed.NODE_ENV === 'production'
  if (production && parsed.DATABASE_URL.startsWith('file:')) {
    // Vercel's filesystem does not persist between requests, so a file database would lose data.
    throw new Error('DATABASE_URL must point at Turso (libsql://...) in production, not a local file.')
  }
  if (production && !isEncryptedDatabaseUrl(parsed.DATABASE_URL)) {
    throw new Error(
      'DATABASE_URL must use an encrypted connection in production (libsql://, https:// or wss://).',
    )
  }
  return {
    env: parsed.NODE_ENV,
    databaseUrl: parsed.DATABASE_URL,
    databaseAuthToken: parsed.DATABASE_AUTH_TOKEN || undefined,
    port: parsed.PORT,
    host: parsed.HOST,
    trustProxy: parsed.TRUST_PROXY ?? production,
    cookieSecure: parsed.COOKIE_SECURE ?? production,
  }
}
