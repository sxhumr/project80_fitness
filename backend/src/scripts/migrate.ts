import { createDb } from '../db/client.js'
import { runMigrations } from '../db/migrate.js'
import { loadConfig } from '../config.js'

/** Applies the SQL migrations in backend/drizzle. Run explicitly; the app never migrates on a request. */
const config = loadConfig()
await runMigrations(createDb(config.databaseUrl, config.databaseAuthToken))
console.log('Migrations applied.')
