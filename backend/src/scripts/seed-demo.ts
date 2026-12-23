import { createDb } from '../db/client.js'
import { loadConfig } from '../config.js'
import { seedDemo } from '../demo/seed.js'

/** Creates or resets the read-only demo account and its fictional data. It never touches the owner. */
const config = loadConfig()
await seedDemo(createDb(config.databaseUrl, config.databaseAuthToken))
console.log('Demo account seeded.')
