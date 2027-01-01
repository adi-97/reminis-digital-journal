import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { serveStatic } from '@hono/node-server/serve-static'
import { Hono } from 'hono'
import { bodyLimit } from 'hono/body-limit'
import { secureHeaders } from 'hono/secure-headers'
import { toIso } from '../shared/dates'
import { SPEECH_FILES } from '../shared/speech'
import type { DocNode, EntryBody, GoalFields, JournalKind, SearchQuery } from '../shared/types'
import { createBackup, PHOTO_NAME, RECORDING_NAME, restoreBackup, savePhoto, saveRecording } from './backup'
import type { Store } from './store'

const MB = 1024 * 1024
const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1'])
const MEDIA_TYPES: Record<string, string> = {
  jpg: 'image/jpeg', png: 'image/png', webp: 'image/webp', webm: 'audio/webm', m4a: 'audio/mp4', ogg: 'audio/ogg'
}

interface TemplateFields { name: string; description: string; content: DocNode }

export function createApp(store: Store, media: string, speech = 'speech'): Hono {
  const app = new Hono()

  app.use(
    secureHeaders({
      contentSecurityPolicy: {
        defaultSrc: ["'self'"], scriptSrc: ["'self'", "'wasm-unsafe-eval'"], styleSrc: ["'self'", "'unsafe-inline'"], imgSrc: ["'self'", 'data:'],
        fontSrc: ["'self'", 'data:'], frameAncestors: ["'none'"]
      }
    })
  )

  // There are no accounts yet, so only pages from this computer may talk to the server.
  // Checking both headers stops other websites from reading or changing the journal through the browser.
  app.use(async (c, next) => {
    const url = new URL(c.req.url)
    const origin = c.req.header('Origin')
    if (!LOCAL_HOSTS.has(url.hostname) || (origin && origin !== `http://${url.host}`)) {
      return c.json({ error: 'This journal only answers to its own page on this computer.' }, 403)
    }
    await next()
  })

  const api = new Hono()
  const limit = (size: number, error: string) => bodyLimit({ maxSize: size, onError: (c) => c.json({ error }, 413) })
  api.use('/photos', limit(11 * MB, 'Photos can be up to 10 MB.'))
  api.use('/recordings', limit(101 * MB, 'Voice notes can be up to 100 MB.'))
  api.use('/backup', limit(1024 * MB, 'That backup is too large to open here.'))
  for (const path of ['/entries/*', '/templates/*', '/search', '/journals/*', '/goals/*']) api.use(path, limit(5 * MB, 'This page is too large to save.'))

  api.get('/journals', (c) => c.json(store.listJournals()))
  api.post('/journals', async (c) => {
    const { kind, name } = await c.req.json<{ kind: JournalKind; name: string }>()
    return c.json(store.createJournal(kind, name), 201)
  })
  api.put('/journals/:id', async (c) =>
    c.json(store.updateJournal(c.req.param('id'), await c.req.json<{ name: string; emblem: string }>()))
  )
  api.delete('/journals/:id', (c) => {
    store.deleteJournal(c.req.param('id'))
    return c.body(null, 204)
  })
  api.post('/journals/:id/undelete', (c) => {
    store.undeleteJournal(c.req.param('id'))
    return c.body(null, 204)
  })

  api.get('/journals/:id/goals', (c) => c.json(store.listGoals(c.req.param('id'))))
  api.post('/journals/:id/goals', async (c) => c.json(store.createGoal(c.req.param('id'), await c.req.json<GoalFields>()), 201))
  api.put('/goals/:id', async (c) => c.json(store.updateGoal(c.req.param('id'), await c.req.json<GoalFields>())))
  api.delete('/goals/:id', (c) => {
    store.deleteGoal(c.req.param('id'))
    return c.body(null, 204)
  })
  api.post('/goals/:id/undelete', (c) => {
    store.undeleteGoal(c.req.param('id'))
    return c.body(null, 204)
  })
  api.put('/goals/:id/marks/:date', async (c) => {
    const { amount } = await c.req.json<{ amount: number }>()
    return c.json(store.markGoal(c.req.param('id'), c.req.param('date'), amount))
  })

  // Without a journal named, these mean the first one.
  api.get('/entries', (c) => c.json(store.listEntries(c.req.query('journal'))))
  api.post('/entries', async (c) => {
    const { date, templateId, journal } = await c.req.json<{ date: string; templateId?: string; journal?: string }>()
    return c.json(store.createEntry(date, templateId, journal), 201)
  })
  api.get('/entries/:id', (c) => {
    const entry = store.getEntry(c.req.param('id'))
    return entry ? c.json(entry) : c.json({ error: 'Entry not found' }, 404)
  })
  api.put('/entries/:id', async (c) => {
    const { revision, body } = await c.req.json<{ revision: number; body: EntryBody }>()
    const result = store.saveEntry(c.req.param('id'), revision, body)
    return result.ok ? c.json(result.entry) : c.json(result.current, 409)
  })
  api.delete('/entries/:id', (c) => {
    store.deleteEntry(c.req.param('id'))
    return c.body(null, 204)
  })
  api.post('/entries/:id/undelete', (c) => {
    store.undeleteEntry(c.req.param('id'))
    return c.body(null, 204)
  })

  // Searches are POSTed so private words never end up in a URL or browser history.
  api.post('/search', async (c) => c.json(store.search(await c.req.json<SearchQuery>())))
  api.get('/tags', (c) => c.json(store.listTags(c.req.query('journal'))))

  api.get('/entries/:id/versions', (c) => c.json(store.listVersions(c.req.param('id'))))
  api.post('/entries/:id/versions', async (c) => {
    const { label } = await c.req.json<{ label: string }>()
    return c.json(store.nameVersion(c.req.param('id'), label), 201)
  })
  api.get('/entries/:id/versions/:version', (c) => {
    const version = store.getVersion(c.req.param('id'), c.req.param('version'))
    return version ? c.json(version) : c.json({ error: 'Version not found' }, 404)
  })
  api.post('/entries/:id/versions/:version/restore', (c) =>
    c.json(store.restoreVersion(c.req.param('id'), c.req.param('version')))
  )

  api.get('/templates', (c) => c.json(store.listTemplates()))
  api.post('/templates', async (c) => {
    const { name, description, content } = await c.req.json<TemplateFields>()
    return c.json(store.saveTemplate({ name, description, content }), 201)
  })
  api.put('/templates/:id', async (c) => {
    const { name, description, content } = await c.req.json<TemplateFields>()
    return c.json(store.saveTemplate({ id: c.req.param('id'), name, description, content }))
  })
  api.post('/templates/:id/duplicate', (c) => c.json(store.duplicateTemplate(c.req.param('id')), 201))
  api.delete('/templates/:id', (c) => {
    store.deleteTemplate(c.req.param('id'))
    return c.body(null, 204)
  })

  api.post('/photos', async (c) => c.json({ src: savePhoto(media, new Uint8Array(await c.req.arrayBuffer())) }, 201))
  api.post('/recordings', async (c) =>
    c.json({ src: saveRecording(media, new Uint8Array(await c.req.arrayBuffer())) }, 201)
  )
  for (const [path, allowed] of [['/photos/:name', PHOTO_NAME], ['/recordings/:name', RECORDING_NAME]] as const) {
    api.get(path, (c) => {
      const name = c.req.param('name')
      if (!allowed.test(name) || !existsSync(join(media, name))) return c.json({ error: 'File not found' }, 404)
      const bytes = new Uint8Array(readFileSync(join(media, name)))
      const headers = {
        'Content-Type': MEDIA_TYPES[name.split('.')[1]],
        'Cache-Control': 'private, max-age=31536000, immutable',
        'Accept-Ranges': 'bytes'
      }
      // Browsers ask for part of a recording when someone skips through it; Safari plays nothing without this.
      const range = /^bytes=(\d+)-(\d*)$/.exec(c.req.header('Range') ?? '')
      if (!range) return c.body(bytes, 200, headers)
      const from = Number(range[1])
      const to = Math.min(range[2] ? Number(range[2]) : Infinity, bytes.length - 1)
      if (from > to) return c.body(null, 416, { 'Content-Range': `bytes */${bytes.length}` })
      return c.body(bytes.slice(from, to + 1), 206, { ...headers, 'Content-Range': `bytes ${from}-${to}/${bytes.length}` })
    })
  }

  api.get('/speech/:name', (c) => {
    const name = SPEECH_FILES.find((file) => file === c.req.param('name'))
    if (!name || !existsSync(join(speech, name))) {
      return c.json({ error: 'The speech files are not on this computer yet. Run "npm run speech" once, then try again.' }, 404)
    }
    return c.body(new Uint8Array(readFileSync(join(speech, name))), 200, {
      'Content-Type': name.endsWith('.wasm') ? 'application/wasm' : 'application/octet-stream',
      'Cache-Control': 'no-store'
    })
  })

  api.get('/backup', (c) =>
    c.body(new Uint8Array(createBackup(store, media)), 200, {
      'Content-Type': 'application/zip',
      'Content-Disposition': `attachment; filename="reminis-${toIso(new Date())}.zip"`
    })
  )
  api.post('/backup', async (c) => c.json(restoreBackup(store, media, new Uint8Array(await c.req.arrayBuffer()))))

  api.notFound((c) => c.json({ error: 'Not found' }, 404))
  app.route('/api', api)
  app.use(serveStatic({ root: './dist' }))

  app.onError((error, c) => {
    // The store throws plain errors with readable messages; anything else is a fault worth logging.
    if (error.constructor === Error && !('code' in error)) {
      return c.json({ error: error.message }, error.message.endsWith('not found') ? 404 : 400)
    }
    if (error instanceof SyntaxError) return c.json({ error: 'That request could not be read.' }, 400)
    console.error(error)
    return c.json({ error: 'Something went wrong on the journal server.' }, 500)
  })
  return app
}
