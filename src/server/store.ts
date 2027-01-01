import { randomUUID } from 'node:crypto'
import { existsSync } from 'node:fs'
import { DatabaseSync } from 'node:sqlite'
import { docToText, EMPTY_DOC } from '../shared/doc'
import { isIsoDate, toIso } from '../shared/dates'
import { KINDS, periodStart } from '../shared/goals'
import { JOURNAL_KINDS, MAIN_JOURNAL, MOODS } from '../shared/types'
import type {
  DocNode, Entry, EntryBody, EntrySummary, Goal, GoalFields, GoalMark, Journal, JournalKind, Mood, SaveResult, SearchQuery, Template, Version, VersionKind, VersionSummary
} from '../shared/types'
import { BUILT_IN_TEMPLATES } from './templates'

/** Autosaves this close together share one version, so history stays readable. */
export const AUTO_VERSION_WINDOW = 10 * 60 * 1000

/** Each step brings a journal from the version before it. Never edit one that has been used: add another. */
const MIGRATIONS = [`
  CREATE TABLE entries (
    id TEXT PRIMARY KEY, date TEXT NOT NULL, title TEXT NOT NULL, content TEXT NOT NULL,
    plain_text TEXT NOT NULL, mood TEXT, tags TEXT NOT NULL, revision INTEGER NOT NULL,
    created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL, deleted_at INTEGER
  );
  CREATE INDEX entries_by_date ON entries (date, created_at);
  CREATE TABLE versions (
    id TEXT PRIMARY KEY, entry_id TEXT NOT NULL REFERENCES entries (id), number INTEGER NOT NULL,
    kind TEXT NOT NULL, label TEXT, title TEXT NOT NULL, content TEXT NOT NULL, mood TEXT, tags TEXT NOT NULL,
    created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL, UNIQUE (entry_id, number)
  );
  CREATE TABLE templates (
    id TEXT PRIMARY KEY, name TEXT NOT NULL, description TEXT NOT NULL, content TEXT NOT NULL, created_at INTEGER NOT NULL
  );
`, `
  CREATE TABLE journals (
    id TEXT PRIMARY KEY, name TEXT NOT NULL, emblem TEXT NOT NULL, kind TEXT NOT NULL,
    created_at INTEGER NOT NULL, deleted_at INTEGER
  );
  INSERT INTO journals VALUES ('${MAIN_JOURNAL}', '', '', 'diary', 0, NULL);
  ALTER TABLE entries ADD COLUMN journal_id TEXT NOT NULL DEFAULT '${MAIN_JOURNAL}';
  CREATE INDEX entries_by_journal ON entries (journal_id, date, created_at);
  CREATE TABLE goals (
    id TEXT PRIMARY KEY, journal_id TEXT NOT NULL REFERENCES journals (id), name TEXT NOT NULL, emoji TEXT NOT NULL,
    target REAL NOT NULL, unit TEXT NOT NULL, per TEXT NOT NULL, created_at INTEGER NOT NULL, deleted_at INTEGER
  );
  CREATE TABLE goal_marks (
    goal_id TEXT NOT NULL REFERENCES goals (id), date TEXT NOT NULL, amount REAL NOT NULL, target REAL NOT NULL,
    PRIMARY KEY (goal_id, date)
  );
`]

interface BodyRow { title: string; content: string; mood: string | null; tags: string }
interface EntryRow extends BodyRow {
  id: string; date: string; plain_text: string; revision: number; created_at: number; updated_at: number; deleted_at: number | null
  journal_id: string
}
interface JournalRow { id: string; name: string; emblem: string; kind: JournalKind; created_at: number; deleted_at: number | null }
interface GoalRow extends GoalFields { id: string; created_at: number; deleted_at: number | null }
interface VersionRow extends BodyRow {
  id: string; number: number; kind: VersionKind; label: string | null; created_at: number; updated_at: number
}
interface TemplateRow { id: string; name: string; description: string; content: string }

export interface Archive {
  format: 'digital-journal'
  version: 1
  /** Missing in backups from before there were several journals. */
  journals?: (Journal & { goals: Goal[] })[]
  entries: (Omit<Entry, 'journal'> & { journal?: string } & { versions: (Version & { createdAt: number })[] })[]
  templates: Template[]
}

export function cleanTags(tags: string[]): string[] {
  const seen = new Map<string, string>()
  for (const raw of tags) {
    const tag = raw.trim().replace(/^#/, '').slice(0, 40)
    if (tag && !seen.has(tag.toLowerCase())) seen.set(tag.toLowerCase(), tag)
  }
  return [...seen.values()]
}

const bodyOf = (row: BodyRow): EntryBody => ({
  title: row.title,
  content: JSON.parse(row.content) as DocNode,
  mood: row.mood as Mood | null,
  tags: JSON.parse(row.tags) as string[]
})

const toEntry = (row: EntryRow): Entry => ({
  ...bodyOf(row), id: row.id, journal: row.journal_id, date: row.date, revision: row.revision, createdAt: row.created_at, updatedAt: row.updated_at
})

const toSummary = (row: EntryRow): EntrySummary => ({
  id: row.id, date: row.date, title: row.title, mood: row.mood as Mood | null, tags: JSON.parse(row.tags) as string[],
  excerpt: row.plain_text.replace(/\s+/g, ' ').trim().slice(0, 140),
  written: row.revision > 1
})

const toVersionSummary = (row: VersionRow): VersionSummary => ({
  id: row.id, number: row.number, kind: row.kind, label: row.label, updatedAt: row.updated_at
})

const toTemplate = (row: TemplateRow): Template => ({
  id: row.id, name: row.name, description: row.description, content: JSON.parse(row.content) as DocNode, builtIn: false
})

const toJournal = (row: JournalRow): Journal => ({
  id: row.id, name: row.name, emblem: row.emblem, kind: row.kind, createdAt: row.created_at
})

function cleanGoal(fields: GoalFields): GoalFields {
  const name = String(fields.name ?? '').trim().slice(0, 60)
  const target = Number(fields.target)
  if (!name) throw new Error('Please give this goal a name.')
  if (!(target > 0 && target <= 1_000_000)) throw new Error('A goal needs an amount above zero, up to a million.')
  if (fields.per !== 'day' && fields.per !== 'week') throw new Error('A goal is for each day or each week.')
  return { name, emoji: String(fields.emoji ?? '').slice(0, 16) || '🎯', target, unit: String(fields.unit ?? '').trim().slice(0, 20), per: fields.per }
}

const sameBody = (a: BodyRow, b: BodyRow): boolean =>
  a.title === b.title && a.content === b.content && a.mood === b.mood && a.tags === b.tags

function toRow(body: EntryBody): BodyRow {
  if (body.content?.type !== 'doc') throw new Error('Entry content is not a document')
  if (body.mood !== null && !MOODS.includes(body.mood)) throw new Error('Unknown mood')
  return {
    title: String(body.title), content: JSON.stringify(body.content), mood: body.mood, tags: JSON.stringify(cleanTags(body.tags))
  }
}

export class Store {
  private db: DatabaseSync

  constructor(path: string, private now: () => number = Date.now) {
    this.db = new DatabaseSync(path)
    this.db.exec('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;')
    const { user_version: version } = this.db.prepare('PRAGMA user_version').get() as { user_version: number }
    if (version > MIGRATIONS.length) throw new Error('This journal was made by a newer version of the app.')
    if (version === MIGRATIONS.length) return
    // A copy from before the change, in case anything about it turns out to be wrong.
    const copy = `${path}.v${version}`
    if (version > 0 && path !== ':memory:' && !existsSync(copy)) this.db.prepare('VACUUM INTO ?').run(copy)
    this.transaction(() => this.db.exec(`${MIGRATIONS.slice(version).join('')} PRAGMA user_version = ${MIGRATIONS.length};`))
  }

  close(): void {
    this.db.close()
  }

  private transaction<T>(work: () => T): T {
    this.db.exec('BEGIN IMMEDIATE')
    try {
      const result = work()
      this.db.exec('COMMIT')
      return result
    } catch (error) {
      this.db.exec('ROLLBACK')
      throw error
    }
  }

  private all<T>(sql: string, ...params: (string | number | null)[]): T[] {
    return this.db.prepare(sql).all(...params) as T[]
  }

  private run(sql: string, ...params: (string | number | null)[]): void {
    this.db.prepare(sql).run(...params)
  }

  private entryRow(id: string): EntryRow {
    const [row] = this.all<EntryRow>('SELECT * FROM entries WHERE id = ? AND deleted_at IS NULL', id)
    if (!row) throw new Error('Entry not found')
    return row
  }

  // Journals

  listJournals(): Journal[] {
    return this.all<JournalRow>('SELECT * FROM journals WHERE deleted_at IS NULL ORDER BY created_at, rowid').map(toJournal)
  }

  private journal(id: string): Journal {
    const found = this.listJournals().find((j) => j.id === id)
    if (!found) throw new Error('Journal not found')
    return found
  }

  createJournal(kind: JournalKind, name: string): Journal {
    if (!JOURNAL_KINDS.includes(kind)) throw new Error('Unknown kind of journal')
    const id = randomUUID()
    return this.transaction(() => {
      this.run(
        'INSERT INTO journals VALUES (?, ?, ?, ?, ?, NULL)',
        id, String(name ?? '').trim().slice(0, 40) || KINDS[kind].name, KINDS[kind].emblem, kind, this.now()
      )
      for (const goal of KINDS[kind].starters) this.createGoal(id, goal)
      return this.journal(id)
    })
  }

  updateJournal(id: string, { name, emblem }: { name: string; emblem: string }): Journal {
    this.journal(id)
    this.run('UPDATE journals SET name = ?, emblem = ? WHERE id = ?', String(name ?? '').slice(0, 40), String(emblem ?? '').slice(0, 16), id)
    return this.journal(id)
  }

  /** Its pages and goals stay where they are, unseen, so this can be undone. */
  deleteJournal(id: string): void {
    if (id === MAIN_JOURNAL) throw new Error('Your first journal always stays.')
    this.journal(id)
    this.run('UPDATE journals SET deleted_at = ? WHERE id = ?', this.now(), id)
  }

  undeleteJournal(id: string): void {
    this.run('UPDATE journals SET deleted_at = NULL WHERE id = ?', id)
  }

  // Goals

  private toGoal(row: GoalRow): Goal {
    const { id, name, emoji, target, unit, per } = row
    const marks = this.all<GoalMark>('SELECT date, amount, target FROM goal_marks WHERE goal_id = ? ORDER BY date', id)
    return { id, name, emoji, target, unit, per, createdAt: row.created_at, marks: marks.map((mark) => ({ ...mark })) }
  }

  private goal(id: string): Goal {
    const [row] = this.all<GoalRow>('SELECT * FROM goals WHERE id = ? AND deleted_at IS NULL', id)
    if (!row) throw new Error('Goal not found')
    return this.toGoal(row)
  }

  listGoals(journal: string): Goal[] {
    this.journal(journal)
    return this.all<GoalRow>('SELECT * FROM goals WHERE journal_id = ? AND deleted_at IS NULL ORDER BY created_at, rowid', journal)
      .map((row) => this.toGoal(row))
  }

  createGoal(journal: string, fields: GoalFields): Goal {
    this.journal(journal)
    const { name, emoji, target, unit, per } = cleanGoal(fields)
    const id = randomUUID()
    this.run('INSERT INTO goals VALUES (?, ?, ?, ?, ?, ?, ?, ?, NULL)', id, journal, name, emoji, target, unit, per, this.now())
    return this.goal(id)
  }

  /** A new target counts from the current day or week on. */
  updateGoal(id: string, fields: GoalFields): Goal {
    return this.transaction(() => {
      const { per } = this.goal(id)
      const { name, emoji, target, unit } = cleanGoal({ ...fields, per })
      this.run('UPDATE goals SET name = ?, emoji = ?, target = ?, unit = ? WHERE id = ?', name, emoji, target, unit, id)
      this.run('UPDATE goal_marks SET target = ? WHERE goal_id = ? AND date >= ?', target, id, periodStart(per, toIso(new Date(this.now()))))
      return this.goal(id)
    })
  }

  deleteGoal(id: string): void {
    this.run('UPDATE goals SET deleted_at = ? WHERE id = ?', this.now(), id)
  }

  undeleteGoal(id: string): void {
    this.run('UPDATE goals SET deleted_at = NULL WHERE id = ?', id)
  }

  markGoal(id: string, date: string, amount: number): Goal {
    if (!isIsoDate(date)) throw new Error('Not a calendar date')
    if (!(typeof amount === 'number' && amount >= 0 && amount <= 10_000_000)) throw new Error('That amount cannot be saved.')
    const { target } = this.goal(id)
    if (amount === 0) this.run('DELETE FROM goal_marks WHERE goal_id = ? AND date = ?', id, date)
    else this.run('INSERT OR REPLACE INTO goal_marks VALUES (?, ?, ?, ?)', id, date, amount, target)
    return this.goal(id)
  }

  // Entries

  listEntries(journal = MAIN_JOURNAL): EntrySummary[] {
    this.journal(journal)
    return this.all<EntryRow>(
      'SELECT * FROM entries WHERE journal_id = ? AND deleted_at IS NULL ORDER BY date, created_at, rowid', journal
    ).map(toSummary)
  }

  getEntry(id: string): Entry | null {
    const [row] = this.all<EntryRow>('SELECT * FROM entries WHERE id = ? AND deleted_at IS NULL', id)
    return row ? toEntry(row) : null
  }

  createEntry(date: string, templateId?: string, journal = MAIN_JOURNAL): Entry {
    if (!isIsoDate(date)) throw new Error('Not a calendar date')
    this.journal(journal)
    const template = templateId ? this.listTemplates().find((t) => t.id === templateId) : undefined
    if (templateId && !template) throw new Error('Template not found')
    const content = template?.content ?? EMPTY_DOC
    const id = randomUUID()
    const now = this.now()
    this.run(
      'INSERT INTO entries VALUES (?, ?, ?, ?, ?, NULL, ?, 1, ?, ?, NULL, ?)',
      id, date, '', JSON.stringify(content), docToText(content), '[]', now, now, journal
    )
    return toEntry(this.entryRow(id))
  }

  saveEntry(id: string, revision: number, body: EntryBody): SaveResult {
    const next = toRow(body)
    return this.transaction(() => {
      const current = this.entryRow(id)
      if (current.revision !== revision) return { ok: false, current: toEntry(current) }
      if (sameBody(current, next)) return { ok: true, entry: toEntry(current) }
      this.writeBody(id, next)
      const latest = this.latestVersion(id)
      if (latest?.kind === 'auto' && this.now() - latest.created_at < AUTO_VERSION_WINDOW) {
        this.run(
          'UPDATE versions SET title = ?, content = ?, mood = ?, tags = ?, updated_at = ? WHERE id = ?',
          next.title, next.content, next.mood, next.tags, this.now(), latest.id
        )
      } else {
        this.addVersion(id, 'auto', null, next)
      }
      return { ok: true, entry: toEntry(this.entryRow(id)) }
    })
  }

  private writeBody(id: string, body: BodyRow): void {
    this.run(
      'UPDATE entries SET title = ?, content = ?, plain_text = ?, mood = ?, tags = ?, revision = revision + 1, updated_at = ? WHERE id = ?',
      body.title, body.content, docToText(JSON.parse(body.content) as DocNode), body.mood, body.tags, this.now(), id
    )
  }

  deleteEntry(id: string): void {
    this.run('UPDATE entries SET deleted_at = ? WHERE id = ?', this.now(), id)
  }

  undeleteEntry(id: string): void {
    this.run('UPDATE entries SET deleted_at = NULL WHERE id = ?', id)
  }

  /** A personal diary is small, so matching in memory keeps every language working and needs no index to maintain. */
  search({ journal = MAIN_JOURNAL, text, tag, mood }: SearchQuery): EntrySummary[] {
    const words = (text ?? '').toLocaleLowerCase().split(/\s+/).filter(Boolean)
    this.journal(journal)
    return this.all<EntryRow>('SELECT * FROM entries WHERE journal_id = ? AND deleted_at IS NULL ORDER BY date DESC, created_at DESC', journal)
      .filter((row) => {
        const tags = (JSON.parse(row.tags) as string[]).map((t) => t.toLocaleLowerCase())
        if (mood && row.mood !== mood) return false
        if (tag && !tags.includes(tag.toLocaleLowerCase())) return false
        const haystack = `${row.title}\n${row.plain_text}\n${tags.join(' ')}`.toLocaleLowerCase()
        return words.every((word) => haystack.includes(word))
      })
      .map(toSummary)
  }

  listTags(journal = MAIN_JOURNAL): string[] {
    return cleanTags(this.listEntries(journal).flatMap((entry) => entry.tags)).sort((a, b) => a.localeCompare(b))
  }

  // Versions

  private latestVersion(entryId: string): VersionRow | undefined {
    return this.all<VersionRow>('SELECT * FROM versions WHERE entry_id = ? ORDER BY number DESC LIMIT 1', entryId)[0]
  }

  private addVersion(entryId: string, kind: VersionKind, label: string | null, body: BodyRow): VersionRow {
    const number = (this.latestVersion(entryId)?.number ?? 0) + 1
    const now = this.now()
    this.run(
      'INSERT INTO versions VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
      randomUUID(), entryId, number, kind, label, body.title, body.content, body.mood, body.tags, now, now
    )
    return this.latestVersion(entryId)!
  }

  listVersions(entryId: string): VersionSummary[] {
    return this.all<VersionRow>('SELECT * FROM versions WHERE entry_id = ? ORDER BY number DESC', entryId).map(toVersionSummary)
  }

  getVersion(entryId: string, versionId: string): Version | null {
    const [row] = this.all<VersionRow>('SELECT * FROM versions WHERE entry_id = ? AND id = ?', entryId, versionId)
    return row ? { ...toVersionSummary(row), ...bodyOf(row) } : null
  }

  nameVersion(entryId: string, label: string): VersionSummary {
    return this.transaction(() =>
      toVersionSummary(this.addVersion(entryId, 'named', label.trim().slice(0, 80) || 'Saved version', this.entryRow(entryId)))
    )
  }

  restoreVersion(entryId: string, versionId: string): Entry {
    return this.transaction(() => {
      const current = this.entryRow(entryId)
      const [target] = this.all<VersionRow>('SELECT * FROM versions WHERE entry_id = ? AND id = ?', entryId, versionId)
      if (!target) throw new Error('Version not found')
      const latest = this.latestVersion(entryId)
      if (!latest || !sameBody(latest, current)) this.addVersion(entryId, 'auto', null, current)
      this.writeBody(entryId, target)
      this.addVersion(entryId, 'restore', `Restored from version ${target.number}`, target)
      return toEntry(this.entryRow(entryId))
    })
  }

  // Templates

  listTemplates(): Template[] {
    return [...BUILT_IN_TEMPLATES, ...this.all<TemplateRow>('SELECT * FROM templates ORDER BY created_at, rowid').map(toTemplate)]
  }

  saveTemplate(input: { id?: string; name: string; description: string; content: DocNode }): Template {
    if (input.content?.type !== 'doc') throw new Error('Template content is not a document')
    const name = input.name.trim().slice(0, 60) || 'Untitled template'
    const description = input.description.trim().slice(0, 140)
    const id = input.id ?? randomUUID()
    if (input.id) {
      if (!this.listTemplates().some((t) => t.id === id && !t.builtIn)) throw new Error('This template cannot be edited')
      this.run('UPDATE templates SET name = ?, description = ?, content = ? WHERE id = ?', name, description, JSON.stringify(input.content), id)
    } else {
      this.run('INSERT INTO templates VALUES (?, ?, ?, ?, ?)', id, name, description, JSON.stringify(input.content), this.now())
    }
    return this.listTemplates().find((t) => t.id === id)!
  }

  duplicateTemplate(id: string): Template {
    const source = this.listTemplates().find((t) => t.id === id)
    if (!source) throw new Error('Template not found')
    return this.saveTemplate({ name: `${source.name} copy`, description: source.description, content: source.content })
  }

  deleteTemplate(id: string): void {
    this.run('DELETE FROM templates WHERE id = ?', id)
  }

  // Backup

  toArchive(): Archive {
    const journals = this.listJournals().map((j) => ({ ...j, goals: this.listGoals(j.id) }))
    const kept = new Set(journals.map((j) => j.id))
    const entries = this.all<EntryRow>('SELECT * FROM entries WHERE deleted_at IS NULL ORDER BY date, created_at, rowid')
      .filter((row) => kept.has(row.journal_id))
    return {
      // The app's first name. Backups made then must still open, so this stays.
      format: 'digital-journal',
      version: 1,
      journals,
      entries: entries.map((row) => ({
        ...toEntry(row),
        versions: this.all<VersionRow>('SELECT * FROM versions WHERE entry_id = ? ORDER BY number', row.id).map((v) => ({
          ...toVersionSummary(v), ...bodyOf(v), createdAt: v.created_at
        }))
      })),
      templates: this.listTemplates().filter((t) => !t.builtIn)
    }
  }

  /** Adds what is missing. Anything already here is left untouched, so importing can never overwrite writing. */
  importArchive(archive: Archive): { added: number; skipped: number } {
    if (archive?.format !== 'digital-journal' || archive.version !== 1) throw new Error('This is not a Reminis backup.')
    return this.transaction(() => {
      let added = 0
      let skipped = 0
      // Pages that return to view with their journal count as added.
      const unseen = new Set(this.all<JournalRow>('SELECT * FROM journals WHERE deleted_at IS NOT NULL').map((j) => j.id))
      for (const journal of archive.journals ?? []) this.importJournal(journal)
      for (const entry of archive.entries) {
        const [existing] = this.all<EntryRow>('SELECT * FROM entries WHERE id = ?', entry.id)
        if (existing) {
          if (existing.deleted_at !== null || unseen.has(existing.journal_id)) {
            this.undeleteEntry(entry.id)
            this.undeleteJournal(existing.journal_id)
            added++
          } else skipped++
          continue
        }
        if (!isIsoDate(entry.date)) throw new Error('The backup contains an invalid date.')
        const body = toRow(entry)
        this.run(
          'INSERT INTO entries VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, ?)',
          entry.id, entry.date, body.title, body.content, docToText(entry.content), body.mood, body.tags, entry.revision, entry.createdAt, entry.updatedAt,
          this.listJournals().some((j) => j.id === entry.journal) ? entry.journal! : MAIN_JOURNAL
        )
        for (const v of entry.versions) {
          const old = toRow(v)
          this.run(
            'INSERT INTO versions VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
            v.id, entry.id, v.number, v.kind, v.label, old.title, old.content, old.mood, old.tags, v.createdAt, v.updatedAt
          )
        }
        added++
      }
      for (const t of archive.templates) {
        this.run('INSERT OR IGNORE INTO templates VALUES (?, ?, ?, ?, ?)', t.id, t.name, t.description, JSON.stringify(t.content), this.now())
      }
      return { added, skipped }
    })
  }

  private importJournal(journal: Journal & { goals: Goal[] }): void {
    if (!JOURNAL_KINDS.includes(journal.kind)) throw new Error('The backup contains an unknown kind of journal.')
    this.run('INSERT OR IGNORE INTO journals VALUES (?, ?, ?, ?, ?, NULL)', journal.id, journal.name, journal.emblem, journal.kind, journal.createdAt)
    this.undeleteJournal(journal.id)
    const here = this.journal(journal.id)
    if (!here.name) this.updateJournal(here.id, { name: journal.name, emblem: here.emblem || journal.emblem })
    for (const goal of journal.goals) {
      const { name, emoji, target, unit, per } = cleanGoal(goal)
      this.run('INSERT OR IGNORE INTO goals VALUES (?, ?, ?, ?, ?, ?, ?, ?, NULL)', goal.id, journal.id, name, emoji, target, unit, per, goal.createdAt)
      this.undeleteGoal(goal.id)
      for (const mark of goal.marks) {
        if (!isIsoDate(mark.date)) throw new Error('The backup contains an invalid date.')
        this.run('INSERT OR IGNORE INTO goal_marks VALUES (?, ?, ?, ?)', goal.id, mark.date, mark.amount, mark.target)
      }
    }
  }
}
