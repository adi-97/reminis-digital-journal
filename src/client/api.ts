import type { Entry, JournalApi } from '../shared/types'

/** Turns any failure into a sentence a person can read. */
export const errorText = (error: unknown): string => String((error as Error)?.message ?? error)

async function request(method: string, path: string, body?: unknown): Promise<Response> {
  const raw = body instanceof Blob
  let response: Response
  try {
    response = await fetch(`/api${path}`, {
      method,
      headers: body === undefined || raw ? undefined : { 'Content-Type': 'application/json' },
      body: raw ? body : JSON.stringify(body)
    })
  } catch {
    throw new Error('The journal server is not answering. Check that it is still running.')
  }
  // 409 carries the other copy of the page, which the caller needs.
  if (!response.ok && response.status !== 409) {
    const detail = (await response.json().catch(() => null)) as { error?: string } | null
    throw new Error(detail?.error ?? 'Something went wrong on the journal server.')
  }
  return response
}

const json = async <T>(method: string, path: string, body?: unknown): Promise<T> =>
  (await (await request(method, path, body)).json()) as T

const id = encodeURIComponent

/** The one place the interface reaches the server. */
export const api: JournalApi = {
  listJournals: () => json('GET', '/journals'),
  createJournal: (kind, name) => json('POST', '/journals', { kind, name }),
  updateJournal: (journal, fields) => json('PUT', `/journals/${id(journal)}`, fields),
  deleteJournal: async (journal) => void (await request('DELETE', `/journals/${id(journal)}`)),
  undeleteJournal: async (journal) => void (await request('POST', `/journals/${id(journal)}/undelete`)),

  listGoals: (journal) => json('GET', `/journals/${id(journal)}/goals`),
  createGoal: (journal, fields) => json('POST', `/journals/${id(journal)}/goals`, fields),
  updateGoal: (goal, fields) => json('PUT', `/goals/${id(goal)}`, fields),
  deleteGoal: async (goal) => void (await request('DELETE', `/goals/${id(goal)}`)),
  undeleteGoal: async (goal) => void (await request('POST', `/goals/${id(goal)}/undelete`)),
  markGoal: (goal, date, amount) => json('PUT', `/goals/${id(goal)}/marks/${date}`, { amount }),

  listEntries: (journal) => json('GET', `/entries?journal=${id(journal)}`),
  getEntry: (entry) => json('GET', `/entries/${id(entry)}`),
  createEntry: (date, templateId, journal) => json('POST', '/entries', { date, templateId, journal }),
  saveEntry: async (entry, revision, body) => {
    const response = await request('PUT', `/entries/${id(entry)}`, { revision, body })
    const saved = (await response.json()) as Entry
    return response.status === 409 ? { ok: false, current: saved } : { ok: true, entry: saved }
  },
  deleteEntry: async (entry) => void (await request('DELETE', `/entries/${id(entry)}`)),
  undeleteEntry: async (entry) => void (await request('POST', `/entries/${id(entry)}/undelete`)),
  search: (query) => json('POST', '/search', query),
  listTags: (journal) => json('GET', `/tags?journal=${id(journal)}`),

  listVersions: (entry) => json('GET', `/entries/${id(entry)}/versions`),
  getVersion: (entry, version) => json('GET', `/entries/${id(entry)}/versions/${id(version)}`),
  nameVersion: (entry, label) => json('POST', `/entries/${id(entry)}/versions`, { label }),
  restoreVersion: (entry, version) => json('POST', `/entries/${id(entry)}/versions/${id(version)}/restore`),

  listTemplates: () => json('GET', '/templates'),
  saveTemplate: ({ id: template, ...fields }) =>
    template ? json('PUT', `/templates/${id(template)}`, fields) : json('POST', '/templates', fields),
  duplicateTemplate: (template) => json('POST', `/templates/${id(template)}/duplicate`),
  deleteTemplate: async (template) => void (await request('DELETE', `/templates/${id(template)}`)),

  addPhoto: async (bytes) => (await json<{ src: string }>('POST', '/photos', new Blob([new Uint8Array(bytes)]))).src,
  addRecording: async (file) => (await json<{ src: string }>('POST', '/recordings', file)).src,
  exportJournal: async () => {
    const response = await request('GET', '/backup')
    const name = /filename="([^"]+)"/.exec(response.headers.get('Content-Disposition') ?? '')?.[1] ?? 'reminis.zip'
    const link = document.createElement('a')
    link.href = URL.createObjectURL(await response.blob())
    link.download = name
    link.click()
    window.setTimeout(() => URL.revokeObjectURL(link.href), 60_000)
    return name
  },
  importJournal: (file) => json('POST', '/backup', file)
}
