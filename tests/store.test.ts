import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { strFromU8, unzipSync } from 'fflate'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { createBackup, restoreBackup, savePhoto } from '../src/server/backup'
import { AUTO_VERSION_WINDOW, Store, type Archive } from '../src/server/store'
import { addDays, currentStreak, isIsoDate, monthGrid, toIso } from '../src/shared/dates'
import { docToMarkdown } from '../src/shared/doc'
import { goalStreak, progressOf } from '../src/shared/goals'
import type { Entry, EntryBody } from '../src/shared/types'

let clock = 0
let store: Store
let folder: string

const body = (text: string, more: Partial<EntryBody> = {}): EntryBody => ({
  title: '', mood: null, tags: [],
  content: { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text }] }] },
  ...more
})

function save(entry: Entry, text: string, more: Partial<EntryBody> = {}): Entry {
  const result = store.saveEntry(entry.id, entry.revision, body(text, more))
  if (!result.ok) throw new Error('unexpected conflict')
  return result.entry
}

beforeEach(() => {
  clock = 1_800_000_000_000
  store = new Store(':memory:', () => clock)
  folder = mkdtempSync(join(tmpdir(), 'journal-test-'))
})
afterEach(() => {
  store.close()
  rmSync(folder, { recursive: true, force: true })
})

describe('version history', () => {
  it('groups autosaves within the window, then starts a new version', () => {
    let entry = store.createEntry('2027-01-01')
    entry = save(entry, 'one')
    clock += AUTO_VERSION_WINDOW - 1
    entry = save(entry, 'two')
    expect(store.listVersions(entry.id)).toHaveLength(1)
    clock += 1
    save(entry, 'three')
    expect(store.listVersions(entry.id).map((v) => v.number)).toEqual([2, 1])
  })

  it('does not record a save that changes nothing', () => {
    const entry = save(store.createEntry('2027-01-01'), 'same')
    expect(save(entry, 'same').revision).toBe(entry.revision)
  })

  it('never overwrites a named version', () => {
    let entry = save(store.createEntry('2027-01-01'), 'draft')
    const named = store.nameVersion(entry.id, 'Keep this')
    entry = save(entry, 'changed')
    expect(store.getVersion(entry.id, named.id)?.content).toEqual(body('draft').content)
    expect(store.listVersions(entry.id).map((v) => v.kind)).toEqual(['auto', 'named', 'auto'])
  })

  it('restores everything and keeps the text it replaced', () => {
    let entry = save(store.createEntry('2027-01-01'), 'first', { title: 'A', mood: 'good', tags: ['home'] })
    const original = store.nameVersion(entry.id, 'first')
    entry = save(entry, 'second', { title: 'B' })
    const restored = store.restoreVersion(entry.id, original.id)
    expect(restored).toMatchObject({ title: 'A', mood: 'good', tags: ['home'], content: body('first').content })
    const versions = store.listVersions(entry.id)
    expect(versions[0].kind).toBe('restore')
    expect(store.getVersion(entry.id, versions[1].id)?.title).toBe('B')
  })

  it('refuses a save based on old text and changes nothing', () => {
    const stale = store.createEntry('2027-01-01')
    save(stale, 'newer')
    const result = store.saveEntry(stale.id, stale.revision, body('older'))
    expect(result.ok).toBe(false)
    expect(store.getEntry(stale.id)?.content).toEqual(body('newer').content)
  })
})

describe('entries', () => {
  it('finds entries by words, tag and mood', () => {
    save(store.createEntry('2027-01-01'), 'Walked by the River', { tags: ['Outside'], mood: 'great' })
    save(store.createEntry('2027-01-02'), 'Stayed in', { tags: ['home'] })
    expect(store.search({ text: 'river walked' })).toHaveLength(1)
    expect(store.search({ tag: 'outside' })).toHaveLength(1)
    expect(store.search({ mood: 'great', text: 'stayed' })).toHaveLength(0)
    expect(store.search({ text: '100%' })).toHaveLength(0)
  })

  it('merges tags that differ only by case or a leading #', () => {
    expect(save(store.createEntry('2027-01-01'), 'x', { tags: ['Home', '#home', ' '] }).tags).toEqual(['Home'])
  })

  it('brings back a deleted entry', () => {
    const entry = store.createEntry('2027-01-01')
    store.deleteEntry(entry.id)
    expect(store.getEntry(entry.id)).toBeNull()
    store.undeleteEntry(entry.id)
    expect(store.getEntry(entry.id)).not.toBeNull()
  })

  it('rejects impossible dates', () => {
    expect(() => store.createEntry('2027-02-30')).toThrow()
  })
})

describe('templates', () => {
  it('copies content, so editing a template leaves entries alone', () => {
    const template = store.duplicateTemplate('builtin:gratitude')
    const entry = store.createEntry('2027-01-01', template.id)
    store.saveTemplate({ ...template, content: body('changed').content })
    expect(store.getEntry(entry.id)?.content).toEqual(template.content)
  })

  it('protects built-in templates', () => {
    expect(() => store.saveTemplate({ id: 'builtin:daily', name: 'x', description: '', content: body('').content })).toThrow()
    store.deleteTemplate('builtin:daily')
    expect(store.listTemplates().some((t) => t.id === 'builtin:daily')).toBe(true)
  })
})

describe('backup', () => {
  const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 1, 2, 3, 4, 5, 6, 7, 8])

  it('round-trips entries, versions, templates and photos without overwriting', () => {
    const photos = join(folder, 'a')
    const src = savePhoto(photos, png)
    const content = { type: 'doc', content: [{ type: 'image', attrs: { src } }] }
    const entry = save(store.createEntry('2027-01-01'), '', { title: 'Trip', content })
    store.nameVersion(entry.id, 'v')
    store.duplicateTemplate('builtin:daily')
    const zip = createBackup(store, photos)
    const name = src.split('/').pop()!
    const files = unzipSync(zip)
    const markdown = Object.keys(files).find((f) => f.endsWith('.md'))!
    expect(strFromU8(files[markdown])).toContain(`../photos/${name}`)

    const other = new Store(':memory:')
    expect(restoreBackup(other, join(folder, 'b'), zip)).toEqual({ added: 1, skipped: 0 })
    expect(other.toArchive()).toEqual(store.toArchive())
    expect(restoreBackup(other, join(folder, 'b'), zip)).toEqual({ added: 0, skipped: 1 })
    other.close()
  })

  it('rejects files that are not photos', () => {
    expect(() => savePhoto(folder, new TextEncoder().encode('<svg onload=x>'))).toThrow()
  })
})

describe('journals and goals', () => {
  it('keeps pages, search and tags of each journal apart', () => {
    const fit = store.createJournal('fitness', ' Gym ')
    expect(fit).toMatchObject({ name: 'Gym', kind: 'fitness' })
    save(store.createEntry('2027-01-01'), 'ran home', { tags: ['home'] })
    const page = save(store.createEntry('2027-01-02', undefined, fit.id), 'ran far', { tags: ['track'] })
    expect(store.listEntries().map((e) => e.date)).toEqual(['2027-01-01'])
    expect(store.listEntries(fit.id).map((e) => e.date)).toEqual(['2027-01-02'])
    expect(store.search({ text: 'ran' })).toHaveLength(1)
    expect(store.search({ text: 'ran', journal: fit.id }).map((e) => e.id)).toEqual([page.id])
    expect(store.listTags(fit.id)).toEqual(['track'])
    expect(() => store.listEntries('nope')).toThrow('Journal not found')
  })

  it('takes a journal away and brings it back, but never the first', () => {
    const study = store.createJournal('study', '')
    store.createEntry('2027-01-01', undefined, study.id)
    store.deleteJournal(study.id)
    expect(store.listJournals().map((j) => j.id)).toEqual(['main'])
    expect(store.toArchive().entries).toEqual([])
    store.undeleteJournal(study.id)
    expect(store.listEntries(study.id)).toHaveLength(1)
    expect(() => store.deleteJournal('main')).toThrow()
  })

  it('counts goals by day and by week, holding the past to its own target', () => {
    const { id } = store.createJournal('goals', '')
    const water = store.createGoal(id, { name: 'Water', emoji: '', target: 8, unit: 'glasses', per: 'day' })
    const today = toIso(new Date(clock))
    for (const back of [1, 2, 3]) store.markGoal(water.id, addDays(today, -back), 8)
    store.markGoal(water.id, today, 5)
    expect(goalStreak(store.listGoals(id)[0], today)).toBe(3)
    const raised = store.updateGoal(water.id, { ...water, target: 10 })
    expect(goalStreak(raised, today)).toBe(3)
    expect(progressOf(raised, today, today)).toEqual({ total: 5, target: 10, done: false })
    expect(goalStreak(store.updateGoal(water.id, { ...water, target: 5 }), addDays(today, 1))).toBe(4)
    expect(store.markGoal(water.id, today, 0).marks).toHaveLength(3)

    const gym = store.createGoal(id, { name: 'Gym', emoji: '', target: 2, unit: '', per: 'week' })
    for (const date of ['2027-03-01', '2027-03-07', '2027-03-08', '2027-03-10']) store.markGoal(gym.id, date, 1)
    const goal = store.listGoals(id)[1]
    expect(progressOf(goal, '2027-03-05', '2027-03-10')).toMatchObject({ total: 2, done: true })
    expect(goalStreak(goal, '2027-03-10')).toBe(2)
    expect(goalStreak(goal, '2027-03-17')).toBe(2)
    expect(goalStreak(goal, '2027-03-24')).toBe(0)
    expect(() => store.markGoal(gym.id, '2027-03-10', -1)).toThrow()
    expect(() => store.createGoal(id, { ...gym, target: 0 })).toThrow()
  })

  it('travels in a backup, and older backups go to the first journal', () => {
    store.updateJournal('main', { name: 'My days', emblem: '🌙' })
    const diet = store.createJournal('diet', 'Food')
    const page = save(store.createEntry('2027-01-01', undefined, diet.id), 'Soup')
    store.markGoal(store.listGoals(diet.id)[0].id, '2027-01-01', 3)
    const archive = JSON.parse(JSON.stringify(store.toArchive())) as Archive
    const other = new Store(':memory:')
    other.importArchive(archive)
    expect(other.toArchive()).toEqual(store.toArchive())
    other.deleteJournal(diet.id)
    expect(other.importArchive(archive)).toEqual({ added: 1, skipped: 0 })
    expect(other.listEntries(diet.id)).toHaveLength(1)
    other.close()

    const old = new Store(':memory:')
    delete archive.journals
    for (const entry of archive.entries) delete entry.journal
    old.importArchive(archive)
    expect(old.listEntries().map((e) => e.id)).toEqual([page.id])
    old.close()
  })

  it('brings a journal from version 1 along without losing anything, and keeps a copy', () => {
    const path = join(folder, 'old.db')
    const before = new DatabaseSync(path)
    before.exec(`
      CREATE TABLE entries (id TEXT PRIMARY KEY, date TEXT NOT NULL, title TEXT NOT NULL, content TEXT NOT NULL,
        plain_text TEXT NOT NULL, mood TEXT, tags TEXT NOT NULL, revision INTEGER NOT NULL,
        created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL, deleted_at INTEGER);
      CREATE INDEX entries_by_date ON entries (date, created_at);
      CREATE TABLE versions (id TEXT PRIMARY KEY, entry_id TEXT NOT NULL REFERENCES entries (id), number INTEGER NOT NULL,
        kind TEXT NOT NULL, label TEXT, title TEXT NOT NULL, content TEXT NOT NULL, mood TEXT, tags TEXT NOT NULL,
        created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL, UNIQUE (entry_id, number));
      CREATE TABLE templates (id TEXT PRIMARY KEY, name TEXT NOT NULL, description TEXT NOT NULL, content TEXT NOT NULL, created_at INTEGER NOT NULL);
      INSERT INTO entries VALUES ('a', '2026-12-31', 'Old', '{"type":"doc"}', '', 'good', '["x"]', 2, 1, 2, NULL);
      INSERT INTO entries VALUES ('b', '2027-01-01', 'Gone', '{"type":"doc"}', '', NULL, '[]', 2, 1, 2, 3);
      INSERT INTO versions VALUES ('v', 'a', 1, 'auto', NULL, 'Old', '{"type":"doc"}', 'good', '["x"]', 1, 2);
      PRAGMA user_version = 1;`)
    before.close()
    for (let times = 0; times < 2; times++) {
      const moved = new Store(path)
      expect(moved.listEntries()).toMatchObject([{ id: 'a', title: 'Old', mood: 'good', tags: ['x'], written: true }])
      expect(moved.listVersions('a')).toHaveLength(1)
      moved.undeleteEntry('b')
      expect(moved.getEntry('b')?.title).toBe('Gone')
      moved.deleteEntry('b')
      moved.close()
    }
    const copy = new DatabaseSync(`${path}.v1`)
    expect(copy.prepare('SELECT count(*) AS n FROM entries').get()).toEqual({ n: 2 })
    copy.close()
  })
})

describe('dates and text', () => {
  it('counts streaks across months, and keeps yesterday’s alive', () => {
    expect(currentStreak(['2027-02-27', '2027-02-28', '2027-03-01'], '2027-03-01')).toBe(3)
    expect(currentStreak(['2027-02-27', '2027-02-28'], '2027-03-01')).toBe(2)
    expect(currentStreak(['2027-02-27'], '2027-03-01')).toBe(0)
  })

  it('handles leap days and month grids', () => {
    expect(addDays('2028-02-28', 1)).toBe('2028-02-29')
    expect(isIsoDate('2027-02-29')).toBe(false)
    const january = monthGrid(2027, 0)
    expect(january.indexOf('2027-01-01')).toBe(4)
    expect(january.filter(Boolean)).toHaveLength(31)
  })

  it('writes lists as Markdown', () => {
    const item = (text: string): object => ({ type: 'listItem', content: [{ type: 'paragraph', content: [{ type: 'text', text }] }] })
    const list = { type: 'orderedList', content: [item('a'), item('b')] }
    expect(docToMarkdown(list as never, (s) => s)).toBe('1. a\n2. b')
  })
})
