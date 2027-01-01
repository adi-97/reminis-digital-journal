import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, expect, it } from 'vitest'
import { createApp } from '../src/server/app'
import { Store } from '../src/server/store'
import type { Entry } from '../src/shared/types'

let store: Store
let folder: string
let call: (method: string, path: string, body?: unknown, headers?: Record<string, string>) => Promise<Response>

beforeEach(() => {
  store = new Store(':memory:')
  folder = mkdtempSync(join(tmpdir(), 'journal-server-'))
  const app = createApp(store, folder)
  call = async (method, path, body, headers) =>
    app.request(`http://localhost:3001/api${path}`, { method, headers, body: body instanceof Uint8Array ? new Blob([new Uint8Array(body)]) : JSON.stringify(body) })
})
afterEach(() => {
  store.close()
  rmSync(folder, { recursive: true, force: true })
})

it('saves, and answers 409 with the newer page when a save is out of date', async () => {
  const entry = (await (await call('POST', '/entries', { date: '2027-01-01' })).json()) as Entry
  const save = (title: string) => call('PUT', `/entries/${entry.id}`, { revision: entry.revision, body: { ...entry, title } })
  expect((await save('first')).status).toBe(200)
  const late = await save('second')
  expect(late.status).toBe(409)
  expect(await late.json()).toMatchObject({ title: 'first' })
})

it('gives readable errors and the right status', async () => {
  expect((await call('GET', '/entries/nope')).status).toBe(404)
  expect((await call('POST', '/entries/nope/versions', { label: 'x' })).status).toBe(404)
  const bad = await call('POST', '/entries', { date: '2027-02-30' })
  expect([bad.status, await bad.json()]).toEqual([400, { error: 'Not a calendar date' }])
  expect((await call('PUT', '/templates/builtin:daily', { name: 'x', description: '', content: { type: 'doc' } })).status).toBe(400)
})

it('makes journals with goals, and answers for the first when none is named', async () => {
  const journal = (await (await call('POST', '/journals', { kind: 'study', name: '' })).json()) as { id: string; name: string }
  expect(journal.name).toBe('Study')
  const goals = (await (await call('GET', `/journals/${journal.id}/goals`)).json()) as { id: string }[]
  expect(goals).toHaveLength(3)
  expect((await call('PUT', `/goals/${goals[0].id}/marks/2027-01-01`, { amount: 5 })).status).toBe(200)
  expect((await call('PUT', `/goals/${goals[0].id}/marks/tomorrow`, { amount: 5 })).status).toBe(400)
  await call('POST', '/entries', { date: '2027-01-01', journal: journal.id })
  expect(await (await call('GET', '/entries')).json()).toEqual([])
  expect(await (await call('GET', `/entries?journal=${journal.id}`)).json()).toHaveLength(1)
  expect((await call('DELETE', '/journals/main')).status).toBe(400)
  expect((await call('GET', '/journals/nope/goals')).status).toBe(404)
})

it('hands out only the known speech files, and says how to get missing ones', async () => {
  const app = createApp(store, folder, folder)
  const ask = (name: string) => app.request(`http://localhost:3001/api/speech/${name}`)
  const missing = await ask('tinyasr.wasm')
  expect(missing.status).toBe(404)
  expect(((await missing.json()) as { error: string }).error).toContain('npm run speech')
  writeFileSync(join(folder, 'tinyasr.wasm'), 'engine')
  writeFileSync(join(folder, 'private.txt'), 'no')
  expect(await (await ask('tinyasr.wasm')).text()).toBe('engine')
  expect((await ask('private.txt')).status).toBe(404)
  expect((await ask('..%2Fprivate.txt')).status).toBe(404)
})

it('refuses other websites and other host names', async () => {
  expect((await call('GET', '/entries', undefined, { Origin: 'https://evil.example' })).status).toBe(403)
  const rebound = createApp(store, folder).request('http://evil.example:3001/api/entries')
  expect((await rebound).status).toBe(403)
  expect((await call('GET', '/entries', undefined, { Origin: 'http://localhost:3001' })).status).toBe(200)
})

it('stores photos, and serves only photos', async () => {
  const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 1, 2, 3, 4])
  const { src } = (await (await call('POST', '/photos', png)).json()) as { src: string }
  const shown = await call('GET', src.replace('/api', ''))
  expect(shown.headers.get('Content-Type')).toBe('image/png')
  expect(new Uint8Array(await shown.arrayBuffer())).toEqual(png)
  expect((await call('GET', '/photos/..%2Fjournal.db')).status).toBe(404)
  expect((await call('POST', '/photos', new TextEncoder().encode('<svg>'))).status).toBe(400)
})

it('stores recordings, serves parts of them, and keeps them in backups', async () => {
  const webm = new Uint8Array([0x1a, 0x45, 0xdf, 0xa3, 5, 6, 7, 8])
  const { src } = (await (await call('POST', '/recordings', webm)).json()) as { src: string }
  const path = src.replace('/api', '')
  const whole = await call('GET', path)
  expect([whole.status, whole.headers.get('Content-Type')]).toEqual([200, 'audio/webm'])
  const part = await call('GET', path, undefined, { Range: 'bytes=4-5' })
  expect([part.status, part.headers.get('Content-Range')]).toEqual([206, 'bytes 4-5/8'])
  expect(new Uint8Array(await part.arrayBuffer())).toEqual(new Uint8Array([5, 6]))
  expect((await call('GET', path, undefined, { Range: 'bytes=99-' })).status).toBe(416)
  expect((await call('POST', '/recordings', new TextEncoder().encode('not audio'))).status).toBe(400)

  const zip = new Uint8Array(await (await call('GET', '/backup')).arrayBuffer())
  const other = mkdtempSync(join(tmpdir(), 'journal-server-'))
  const otherStore = new Store(':memory:')
  try {
    const app = createApp(otherStore, other)
    await app.request('http://localhost:3001/api/backup', { method: 'POST', body: new Blob([zip]) })
    const back = await app.request(`http://localhost:3001${src}`)
    expect(new Uint8Array(await back.arrayBuffer())).toEqual(webm)
  } finally {
    otherStore.close()
    rmSync(other, { recursive: true, force: true })
  }
})
