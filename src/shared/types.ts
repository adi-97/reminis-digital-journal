/** A Tiptap document node. */
export interface DocNode {
  type: string
  attrs?: Record<string, unknown>
  content?: DocNode[]
  text?: string
  marks?: { type: string; attrs?: Record<string, unknown> }[]
}

export const MOODS = ['great', 'good', 'okay', 'low', 'rough'] as const
export type Mood = (typeof MOODS)[number]

/** The parts of an entry that a person edits, and that a version preserves. */
export interface EntryBody {
  title: string
  content: DocNode
  mood: Mood | null
  tags: string[]
}

/** The journal every copy of the app starts with. Pages from before there were several belong to it. */
export const MAIN_JOURNAL = 'main'
export const JOURNAL_KINDS = ['diary', 'fitness', 'diet', 'study', 'goals'] as const
export type JournalKind = (typeof JOURNAL_KINDS)[number]

export interface Journal {
  id: string
  /** Empty until the writer names it. */
  name: string
  emblem: string
  kind: JournalKind
  createdAt: number
}

export interface GoalFields {
  name: string
  emoji: string
  /** How much to reach in each day or week. */
  target: number
  /** What is counted, such as glasses. Empty when it is only done or not done. */
  unit: string
  per: 'day' | 'week'
}

export interface GoalMark {
  date: string
  amount: number
  /** The target at the time, so raising a goal later does not undo what was reached. */
  target: number
}

export interface Goal extends GoalFields {
  id: string
  createdAt: number
  marks: GoalMark[]
}

export interface Entry extends EntryBody {
  id: string
  journal: string
  /** The writer's calendar date, YYYY-MM-DD. */
  date: string
  revision: number
  createdAt: number
  updatedAt: number
}

export interface EntrySummary {
  id: string
  date: string
  title: string
  excerpt: string
  mood: Mood | null
  tags: string[]
  /** False until something is changed on a new page. Leave those out of streaks. */
  written: boolean
}

export type VersionKind = 'auto' | 'named' | 'restore'

export interface VersionSummary {
  id: string
  number: number
  kind: VersionKind
  label: string | null
  updatedAt: number
}

export interface Version extends VersionSummary, EntryBody {}

export interface Template {
  id: string
  name: string
  description: string
  content: DocNode
  builtIn: boolean
}

export interface SearchQuery {
  journal?: string
  text?: string
  tag?: string
  mood?: Mood
}

export type SaveResult = { ok: true; entry: Entry } | { ok: false; current: Entry }

/**
 * Everything the interface can ask the server to do. `src/client/api.ts` implements it over HTTP.
 */
export interface JournalApi {
  listJournals(): Promise<Journal[]>
  /** A journal for goals starts with a few that suit its kind. */
  createJournal(kind: JournalKind, name: string): Promise<Journal>
  updateJournal(id: string, fields: { name: string; emblem: string }): Promise<Journal>
  deleteJournal(id: string): Promise<void>
  undeleteJournal(id: string): Promise<void>

  listGoals(journal: string): Promise<Goal[]>
  createGoal(journal: string, fields: GoalFields): Promise<Goal>
  updateGoal(id: string, fields: GoalFields): Promise<Goal>
  deleteGoal(id: string): Promise<void>
  undeleteGoal(id: string): Promise<void>
  /** Sets the whole amount for one day. */
  markGoal(id: string, date: string, amount: number): Promise<Goal>

  listEntries(journal: string): Promise<EntrySummary[]>
  getEntry(id: string): Promise<Entry | null>
  createEntry(date: string, templateId: string | undefined, journal: string): Promise<Entry>
  saveEntry(id: string, revision: number, body: EntryBody): Promise<SaveResult>
  deleteEntry(id: string): Promise<void>
  undeleteEntry(id: string): Promise<void>
  search(query: SearchQuery): Promise<EntrySummary[]>
  listTags(journal: string): Promise<string[]>

  listVersions(entryId: string): Promise<VersionSummary[]>
  getVersion(entryId: string, versionId: string): Promise<Version | null>
  nameVersion(entryId: string, label: string): Promise<VersionSummary>
  restoreVersion(entryId: string, versionId: string): Promise<Entry>

  listTemplates(): Promise<Template[]>
  saveTemplate(template: { id?: string; name: string; description: string; content: DocNode }): Promise<Template>
  duplicateTemplate(id: string): Promise<Template>
  deleteTemplate(id: string): Promise<void>

  /** Stores a picture and returns the address to show it from. */
  addPhoto(bytes: Uint8Array): Promise<string>
  /** Stores a voice recording and returns the address to play it from. */
  addRecording(file: Blob): Promise<string>
  /** Downloads every journal as a zip and returns its file name. */
  exportJournal(): Promise<string>
  /** Adds pages from a backup that are not already here. */
  importJournal(file: Blob): Promise<{ added: number; skipped: number }>
}
