import { mkdirSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { serve } from '@hono/node-server'
import { createApp } from './app'
import { Store } from './store'

const folder = resolve(process.env.JOURNAL_DATA_DIR ?? 'data')
const port = Number(process.env.PORT ?? 3001)
const media = join(folder, 'media')

mkdirSync(media, { recursive: true })
const store = new Store(join(folder, 'journal.db'))

// Loopback only: without accounts, nobody else on the network should reach it.
const server = serve({ fetch: createApp(store, media).fetch, hostname: '127.0.0.1', port }, () => {
  console.log(`Journal server: http://localhost:${port}\nSaving to: ${folder}`)
})

for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.on(signal, () => {
    server.close()
    store.close()
    process.exit(0)
  })
}
