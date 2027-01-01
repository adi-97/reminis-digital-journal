import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { defineConfig } from '@playwright/test'

// A throwaway folder and its own port, so tests never touch a real journal.
process.env.TEST_DATA_DIR ??= mkdtempSync(join(tmpdir(), 'journal-web-'))

// Set TEST_PORT to run several parts of the suite at the same time, each with its own server and data.
const port = process.env.TEST_PORT ?? '3999'

export default defineConfig({
  testDir: 'tests',
  testMatch: '**/*.spec.ts',
  timeout: 30_000,
  workers: 1,
  use: { baseURL: `http://localhost:${port}`, channel: 'chrome' },
  webServer: {
    command: 'npx tsx src/server/index.ts',
    url: `http://localhost:${port}/api/entries`,
    env: { PORT: port, JOURNAL_DATA_DIR: process.env.TEST_DATA_DIR }
  }
})
