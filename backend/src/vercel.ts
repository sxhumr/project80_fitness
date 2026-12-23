/** The Express app for the Vercel function in api/index.js. Vercel calls it per request; it never listens. */
import { createApp } from './app.js'
import { createDb } from './db/client.js'
import { loadConfig } from './config.js'

const config = loadConfig()
export default createApp({ db: createDb(config.databaseUrl, config.databaseAuthToken), config })
