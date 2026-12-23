import { createApp } from './app.js'
import { createDb } from './db/client.js'
import { loadConfig } from './config.js'

const config = loadConfig()
const app = createApp({ db: createDb(config.databaseUrl, config.databaseAuthToken), config })

app.listen(config.port, config.host, () => {
  console.log(`Project 80 API on http://${config.host}:${config.port}/api`)
})
