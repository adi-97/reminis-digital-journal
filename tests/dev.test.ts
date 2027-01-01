import { createServer as createHttp } from 'node:http'
import type { AddressInfo } from 'node:net'
import { createServer } from 'vite'
import { expect, it } from 'vitest'

it('serves the page its own files in development, not the journal server', async () => {
  const vite = await createServer({ configFile: 'vite.config.ts', logLevel: 'silent', server: { port: 5199, strictPort: false } })
  try {
    await vite.listen()
    const { port } = vite.httpServer!.address() as { port: number }
    // Its name starts like the addresses that are passed on to the server.
    const response = await fetch(`http://127.0.0.1:${port}/api.ts`)
    expect(response.status).toBe(200)
    expect(response.headers.get('Content-Type')).toContain('javascript')
  } finally {
    await vite.close()
  }
})

it('keeps the page’s own address on requests, because the server refuses saves without it', async () => {
  const journal = createHttp((req, res) => res.end(req.headers.host)).listen(0, '127.0.0.1')
  await new Promise((done) => journal.once('listening', done))
  const target = `http://127.0.0.1:${(journal.address() as AddressInfo).port}`
  const vite = await createServer({
    configFile: 'vite.config.ts',
    logLevel: 'silent',
    server: { port: 5299, strictPort: false, proxy: { '/api/': { target } } }
  })
  try {
    await vite.listen()
    const { port } = vite.httpServer!.address() as AddressInfo
    const seen = await (await fetch(`http://127.0.0.1:${port}/api/entries`, { method: 'POST' })).text()
    expect(seen).toBe(`127.0.0.1:${port}`)
  } finally {
    await vite.close()
    journal.close()
  }
})
