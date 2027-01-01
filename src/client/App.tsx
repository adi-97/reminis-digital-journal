import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { diffWords } from 'diff'
import { addDays, currentStreak, formatDate, monthGrid, toIso } from '../shared/dates'
import { KINDS } from '../shared/goals'
import { countWords, docToText, EMPTY_DOC } from '../shared/doc'
import {
  MAIN_JOURNAL,
  MOODS,
  type DocNode,
  type EntrySummary,
  type Journal,
  type Mood,
  type Template,
  type Version,
  type VersionSummary
} from '../shared/types'
import { api, errorText } from './api'
import { JournalEditor } from './Editor'
import { GoalsPanel } from './GoalsPanel'
import {
  IconBackup,
  IconCalendar,
  IconChevronLeft,
  IconChevronRight,
  IconClose,
  IconCopy,
  IconGoals,
  IconHistory,
  IconMood,
  IconPage,
  IconPen,
  IconPlus,
  IconSearch,
  IconTemplate,
  IconThemes,
  IconTrash
} from './icons'
import { CoverFace, Opening, type CoverSpot } from './Opening'
import { PageDecor } from './PageDecor'
import { ShelfRow, type Shelf } from './ShelfRow'
import { Scene, ThemePicker } from './ThemePicker'
import { dress, findTheme, storedPersonal, titleOf } from './themes'
import { useEntry, type SaveStatus } from './useEntry'

type TabId = 'goals' | 'page' | 'calendar' | 'search' | 'templates' | 'history' | 'backup'

const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']

const STATUS_LABEL: Record<SaveStatus, string> = {
  saved: 'Saved',
  waiting: 'Unsaved changes…',
  saving: 'Saving…',
  failed: 'Could not save — retrying',
  conflict: 'Changed elsewhere'
}

function extractPhotoSrcs(node: DocNode): string[] {
  const found: string[] = []
  const walk = (n: DocNode) => {
    if (n.type === 'image' && typeof n.attrs?.src === 'string') {
      found.push(n.attrs.src)
    }
    if (n.content) {
      for (const child of n.content) walk(child)
    }
  }
  walk(node)
  return found
}

function formatTimestamp(ms: number): string {
  return new Intl.DateTimeFormat(undefined, {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit'
  }).format(new Date(ms))
}

interface EditingTemplate {
  id?: string
  name: string
  description: string
  content: DocNode
  key: number
}

/** Only the Windows layout shows these. */
function WindowBar({ title }: { title: string }) {
  return (
    <div className="window-bar" aria-hidden="true">
      <span className="window-title">{title}</span>
      <span className="window-buttons">
        <i>_</i>
        <i>□</i>
        <i>×</i>
      </span>
    </div>
  )
}

/** One journal, closed or open. `picked` is set when it was just taken from the shelf. */
export function App({ journal, shelf, picked }: { journal: Journal; shelf: Shelf; picked: boolean }) {
  const hasGoals = journal.kind !== 'diary'
  const [isOpen, setIsOpen] = useState(false)
  /** Set while the opening animation plays. */
  const [opening, setOpening] = useState<CoverSpot | null>(null)
  const endOpening = useCallback(() => setOpening(null), [])
  const [activeTab, setActiveTab] = useState<TabId>(hasGoals ? 'goals' : 'page')
  const [entries, setEntries] = useState<EntrySummary[]>([])
  const [allTags, setAllTags] = useState<string[]>([])
  const [templates, setTemplates] = useState<Template[]>([])
  const [turnKey, setTurnKey] = useState(0)
  // Small screens show one page of the book at a time.
  const [side, setSide] = useState<'left' | 'right'>(hasGoals ? 'left' : 'right')
  const turning = useRef(false)
  const [personal, setPersonal] = useState(() => storedPersonal(journal))
  const [styling, setStyling] = useState<false | 'themes' | 'yours'>(false)
  const [deleting, setDeleting] = useState(false)
  const theme = useMemo(() => dress(findTheme(personal.themeId), personal.changes[personal.themeId]), [personal])
  const journalName = titleOf(journal)
  const emblem = journal.emblem || theme.motifs[0] || '✦'

  // Calendar state
  const today = toIso(new Date())
  const nowDate = new Date()
  const [calYear, setCalYear] = useState(nowDate.getFullYear())
  const [calMonth, setCalMonth] = useState(nowDate.getMonth())
  const [selectedDate, setSelectedDate] = useState(today)

  // Search state
  const [searchText, setSearchText] = useState('')
  const [searchTag, setSearchTag] = useState('')
  const [searchMood, setSearchMood] = useState<Mood | ''>('')
  const [searchResults, setSearchResults] = useState<EntrySummary[]>([])

  // Tags input
  const [tagDraft, setTagDraft] = useState('')

  // Templates editing state (right page)
  const [editingTemplate, setEditingTemplate] = useState<EditingTemplate | null>(null)
  const [templateNotice, setTemplateNotice] = useState<string | null>(null)

  // History state
  const [versions, setVersions] = useState<VersionSummary[]>([])
  const [selectedVersion, setSelectedVersion] = useState<Version | null>(null)
  const [historyView, setHistoryView] = useState<'as-it-was' | 'changes-since'>('as-it-was')
  const [versionLabel, setVersionLabel] = useState('')
  const [historyNotice, setHistoryNotice] = useState<string | null>(null)

  // Backup state
  const [backupNotice, setBackupNotice] = useState<string | null>(null)
  const [backupError, setBackupError] = useState<string | null>(null)

  // Undo delete toast
  const [deletedUndo, setDeletedUndo] = useState<{ id: string; title: string } | null>(null)
  const [failure, setFailure] = useState<string | null>(null)
  const importInput = useRef<HTMLInputElement>(null)
  const undoTimer = useRef<number | undefined>(undefined)

  const refreshData = useCallback(() => {
    void api.listEntries(journal.id).then(setEntries)
    void api.listTags(journal.id).then(setAllTags)
  }, [journal.id])

  const { entry, status, generation, load, change, flush: saveNow, resolveConflict } = useEntry(refreshData)

  // A recording, drawing or upload in progress belongs to this page, so the page stays until it is finished.
  const editorBusy = useRef(false)
  const onBusy = useCallback((busy: boolean) => {
    editorBusy.current = busy
  }, [])
  const flush = useCallback(async () => {
    if (editorBusy.current) {
      setFailure('Finish or discard what you are adding before leaving this page.')
      return false
    }
    return saveNow()
  }, [saveNow])

  useEffect(() => {
    const onLeave = (event: BeforeUnloadEvent) => {
      if (editorBusy.current) event.preventDefault()
    }
    window.addEventListener('beforeunload', onLeave)
    return () => window.removeEventListener('beforeunload', onLeave)
  }, [])

  const refreshTemplates = useCallback(() => {
    void api.listTemplates().then(setTemplates)
  }, [])

  const refreshVersions = useCallback((entryId: string) => {
    void api.listVersions(entryId).then(setVersions)
  }, [])

  useEffect(() => {
    refreshData()
    refreshTemplates()
  }, [refreshData, refreshTemplates])

  // Any request that fails without its own message is reported here, so nothing fails silently.
  useEffect(() => {
    const onFailure = (event: PromiseRejectionEvent) => setFailure(errorText(event.reason))
    window.addEventListener('unhandledrejection', onFailure)
    return () => window.removeEventListener('unhandledrejection', onFailure)
  }, [])

  // Load versions when entry changes or history tab opens
  useEffect(() => {
    if (entry && activeTab === 'history') {
      refreshVersions(entry.id)
    }
  }, [entry?.id, activeTab, refreshVersions])

  // Search query effect
  useEffect(() => {
    if (activeTab !== 'search') return
    const query = {
      journal: journal.id,
      text: searchText.trim() || undefined,
      tag: searchTag || undefined,
      mood: searchMood || undefined
    }
    const handle = window.setTimeout(() => {
      void api.search(query).then(setSearchResults)
    }, 150)
    return () => window.clearTimeout(handle)
  }, [activeTab, searchText, searchTag, searchMood, entries])

  const openBook = async (cover: HTMLElement) => {
    const box = cover.getBoundingClientRect()
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    setOpening(
      still ? null : { x: box.x + box.width / 2, y: box.y + box.height / 2, width: cover.offsetWidth, height: cover.offsetHeight }
    )
    setIsOpen(true)
    if (!entry) {
      const list = await api.listEntries(journal.id)
      setEntries(list)
      const latest = list.filter((e) => e.date <= today).at(-1) ?? list.at(-1)
      if (latest) {
        const loaded = await api.getEntry(latest.id)
        load(loaded)
      } else {
        const created = await api.createEntry(today, KINDS[journal.kind].template, journal.id)
        load(created)
        refreshData()
      }
      setTurnKey((k) => k + 1)
    }
  }

  const openEntry = async (id: string) => {
    if (!(await flush())) return
    const next = await api.getEntry(id)
    if (!next) return
    setEditingTemplate(null)
    setSelectedVersion(null)
    load(next)
    setActiveTab('page')
    setSide('right')
    setTurnKey((k) => k + 1)
  }

  const position = entry ? entries.findIndex((e) => e.id === entry.id) : -1
  const previousPage = position > 0 ? entries[position - 1] : undefined
  const nextPage = position >= 0 ? entries[position + 1] : undefined

  const turnPage = async (target: EntrySummary | undefined) => {
    if (!target || editingTemplate || turning.current) return
    turning.current = true
    try {
      await openEntry(target.id)
    } finally {
      turning.current = false
    }
  }

  // Alt+arrows always turn the page; Page Up and Page Down do so outside text fields.
  useEffect(() => {
    if (!isOpen) return
    const onKey = (event: KeyboardEvent) => {
      if (event.ctrlKey || event.metaKey || event.shiftKey) return
      const target = event.target as HTMLElement
      const typing = target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName)
      const back = event.altKey ? event.key === 'ArrowLeft' : !typing && event.key === 'PageUp'
      const forward = event.altKey ? event.key === 'ArrowRight' : !typing && event.key === 'PageDown'
      if (!back && !forward) return
      event.preventDefault()
      void turnPage(back ? previousPage : nextPage)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  const writeOnDate = async (date: string, templateId?: string) => {
    if (editingTemplate) {
      setTemplateNotice('Save or cancel this template before leaving it.')
      setSide('left')
      return
    }
    if (!(await flush())) return
    const created = await api.createEntry(date, templateId ?? KINDS[journal.kind].template, journal.id)
    setEditingTemplate(null)
    setSelectedVersion(null)
    load(created)
    refreshData()
    setActiveTab('page')
    setSide('right')
    setTurnKey((k) => k + 1)
  }

  const handleDeleteEntry = async () => {
    if (!entry || !(await flush())) return
    const id = entry.id
    const title = entry.title || formatDate(entry.date, { month: 'short', day: 'numeric' })
    await api.deleteEntry(id)
    load(null)
    setSelectedVersion(null)
    refreshData()
    window.clearTimeout(undoTimer.current)
    setDeletedUndo({ id, title })
    undoTimer.current = window.setTimeout(() => setDeletedUndo(null), 8000)
  }

  const handleUndoDelete = async () => {
    if (!deletedUndo || !(await flush())) return
    const id = deletedUndo.id
    window.clearTimeout(undoTimer.current)
    setDeletedUndo(null)
    await api.undeleteEntry(id)
    refreshData()
    const restored = await api.getEntry(id)
    if (restored) {
      load(restored)
      setTurnKey((k) => k + 1)
    }
  }

  const addTag = (raw: string) => {
    if (!entry) return
    const clean = raw.trim().toLowerCase()
    if (!clean || entry.tags.includes(clean)) {
      setTagDraft('')
      return
    }
    change({ tags: [...entry.tags, clean] })
    setTagDraft('')
  }

  const removeTag = (tag: string) => {
    if (!entry) return
    change({ tags: entry.tags.filter((t) => t !== tag) })
  }

  const suggestedTags = useMemo(() => {
    if (!entry) return []
    const q = tagDraft.trim().toLowerCase()
    return allTags
      .filter((t) => !entry.tags.includes(t) && (!q || t.includes(q)))
      .slice(0, 6)
  }, [allTags, entry, tagDraft])

  const entryPhotos = useMemo(() => (entry ? extractPhotoSrcs(entry.content) : []), [entry?.content])
  const wordCount = useMemo(() => (entry ? countWords(entry.content) : 0), [entry?.content])

  // Calendar helpers
  const writtenDates = useMemo(() => entries.filter((e) => e.written).map((e) => e.date), [entries])
  const streak = useMemo(() => currentStreak(writtenDates, today), [writtenDates, today])
  const gridCells = useMemo(() => monthGrid(calYear, calMonth), [calYear, calMonth])

  const entriesByDate = useMemo(() => {
    const map = new Map<string, EntrySummary[]>()
    for (const e of entries) {
      const list = map.get(e.date) ?? []
      list.push(e)
      map.set(e.date, list)
    }
    return map
  }, [entries])

  const chosenDayEntries = entriesByDate.get(selectedDate) ?? []

  const stepMonth = (delta: number) => {
    const d = new Date(Date.UTC(calYear, calMonth + delta, 1))
    setCalYear(d.getUTCFullYear())
    setCalMonth(d.getUTCMonth())
  }

  // Templates handlers
  const handleStartNewTemplate = async () => {
    if (!(await flush())) return
    setSelectedVersion(null)
    setTemplateNotice(null)
    setEditingTemplate({
      name: 'New template',
      description: '',
      content: EMPTY_DOC,
      key: Date.now()
    })
    setSide('right')
  }

  const handleEditTemplate = async (t: Template) => {
    if (t.builtIn) return
    if (!(await flush())) return
    setSelectedVersion(null)
    setTemplateNotice(null)
    setEditingTemplate({
      id: t.id,
      name: t.name,
      description: t.description,
      content: t.content,
      key: Date.now()
    })
    setSide('right')
  }

  const handleSaveTemplate = async () => {
    if (!editingTemplate) return
    setSide('left')
    const name = editingTemplate.name.trim()
    if (!name) {
      setTemplateNotice('Please give this template a name.')
      return
    }
    try {
      await api.saveTemplate({
        id: editingTemplate.id,
        name,
        description: editingTemplate.description.trim(),
        content: editingTemplate.content
      })
      refreshTemplates()
      setEditingTemplate(null)
      setTemplateNotice('Template saved.')
    } catch (err) {
      setTemplateNotice(errorText(err))
    }
  }

  const handleDuplicateTemplate = async (id: string) => {
    try {
      await api.duplicateTemplate(id)
      refreshTemplates()
      setTemplateNotice('Template duplicated.')
    } catch (err) {
      setTemplateNotice(errorText(err))
    }
  }

  const handleDeleteTemplate = async (id: string) => {
    try {
      await api.deleteTemplate(id)
      if (editingTemplate?.id === id) setEditingTemplate(null)
      refreshTemplates()
      setTemplateNotice('Template deleted.')
    } catch (err) {
      setTemplateNotice(errorText(err))
    }
  }

  // History handlers
  const handleSaveNamedVersion = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!entry) return
    const label = versionLabel.trim()
    if (!label) return
    if (!(await flush())) return
    try {
      await api.nameVersion(entry.id, label)
      setVersionLabel('')
      setHistoryNotice(`Saved version “${label}”.`)
      refreshVersions(entry.id)
    } catch (err) {
      setHistoryNotice(errorText(err))
    }
  }

  const handleSelectVersion = async (summary: VersionSummary) => {
    if (!entry || !(await flush())) return
    const v = await api.getVersion(entry.id, summary.id)
    if (!v) return
    setEditingTemplate(null)
    setSelectedVersion(v)
    setHistoryView('as-it-was')
    setSide('right')
    setTurnKey((k) => k + 1)
  }

  const handleRestoreVersion = async () => {
    if (!entry || !selectedVersion || !(await flush())) return
    const restored = await api.restoreVersion(entry.id, selectedVersion.id)
    load(restored)
    setSelectedVersion(null)
    refreshData()
    refreshVersions(entry.id)
    setHistoryNotice('Version restored.')
    setTurnKey((k) => k + 1)
  }

  // Backup handlers
  const handleExport = async () => {
    setBackupError(null)
    setBackupNotice(null)
    if (!(await flush())) return
    try {
      setBackupNotice(`${await api.exportJournal()} is in your downloads.`)
    } catch (err) {
      setBackupError(errorText(err))
    }
  }

  const handleImport = async (file: File) => {
    setBackupError(null)
    setBackupNotice(null)
    if (!(await flush())) return
    try {
      const result = await api.importJournal(file)
      refreshData()
      refreshTemplates()
      await shelf.refresh()
      setBackupNotice(
        `Added ${result.added} ${result.added === 1 ? 'page' : 'pages'}` +
          (result.skipped > 0 ? `, skipped ${result.skipped} already here.` : '.')
      )
    } catch (err) {
      setBackupError(errorText(err))
    }
  }

  const diffParts = useMemo(() => {
    if (!entry || !selectedVersion) return []
    const asText = (page: Pick<Version, 'title' | 'mood' | 'tags' | 'content'>) =>
      [
        page.title || 'Untitled page',
        `Mood: ${page.mood ?? 'none'}`,
        `Tags: ${page.tags.join(', ') || 'none'}`,
        '',
        docToText(page.content)
      ].join('\n')
    return diffWords(asText(selectedVersion), asText(entry))
  }, [entry, selectedVersion])

  const switchTab = (tab: TabId) => {
    setSide('left')
    if (editingTemplate && tab !== 'templates') {
      setTemplateNotice('Save or cancel this template before leaving it.')
      return
    }
    setActiveTab(tab)
    if (tab !== 'history') setSelectedVersion(null)
  }

  const studio = styling && (
    <ThemePicker
      key={styling}
      journal={journal}
      startOn={styling}
      onTitle={shelf.retitle}
      personal={personal}
      onChange={setPersonal}
      onClose={() => setStyling(false)}
    />
  )
  const failureToast = failure && (
    <div className="toast" role="alert">
      <span>{failure}</span>
      <button type="button" onClick={() => setFailure(null)}>
        Dismiss
      </button>
    </div>
  )
  const onShelf: Shelf = {
    ...shelf,
    pick: (id) => (editingTemplate ? setFailure('Open this journal and save or cancel your template first.') : shelf.pick(id)),
    startNew: () => (editingTemplate ? setFailure('Open this journal and save or cancel your template first.') : shelf.startNew())
  }

  if (!isOpen) {
    return (
      <main className={`desk closed ${styling ? 'styling' : ''}`}>
        {personal.drifting && <Scene theme={theme} />}
        <button type="button" className="themes-btn cover-themes" aria-expanded={Boolean(styling)} onClick={() => setStyling(styling ? false : 'themes')}>
          <IconThemes size={17} />
          Themes
        </button>
        <div className="cover-scene">
          <button
            type="button"
            className="closed-book"
            autoFocus={picked}
            onClick={(event) => void openBook(event.currentTarget)}
            aria-label={`Open ${journalName}`}
          >
            <CoverFace name={journalName} emblem={emblem} />
          </button>
          {deleting ? (
            <div className="cover-hint cover-sure" role="alertdialog" aria-label={`Delete ${journalName}?`}>
              <span>
                Delete “{journalName}” and its {entries.length} {entries.length === 1 ? 'page' : 'pages'}?
              </span>
              <button type="button" onClick={() => void shelf.remove()}>Delete</button>
              <button type="button" autoFocus onClick={() => setDeleting(false)}>Keep it</button>
            </div>
          ) : (
            <div className="cover-hint">
              <span>Tap the cover to open</span>
              <button type="button" aria-label={`Rename ${journalName}`} title="Rename" onClick={() => setStyling('yours')}>
                <IconPen size={15} />
              </button>
              {journal.id !== MAIN_JOURNAL && (
                <button type="button" aria-label={`Delete ${journalName}`} title="Delete" onClick={() => setDeleting(true)}>
                  <IconTrash size={15} />
                </button>
              )}
            </div>
          )}
          <ShelfRow shelf={onShelf} open={journal.id} />
        </div>
        {studio}
        {failureToast}
      </main>
    )
  }

  const tabs: { id: TabId; label: string; icon: React.ReactNode }[] = [
    ...(hasGoals ? [{ id: 'goals' as const, label: 'Goals', icon: <IconGoals size={18} /> }] : []),
    { id: 'page', label: 'Details', icon: <IconPage size={18} /> },
    { id: 'calendar', label: 'Calendar', icon: <IconCalendar size={18} /> },
    { id: 'search', label: 'Search', icon: <IconSearch size={18} /> },
    { id: 'templates', label: 'Templates', icon: <IconTemplate size={18} /> },
    { id: 'history', label: 'History', icon: <IconHistory size={18} /> },
    { id: 'backup', label: 'Backup', icon: <IconBackup size={18} /> }
  ]

  return (
    <main className={`desk ${styling ? 'styling' : ''} ${opening ? 'arriving' : ''}`}>
      {personal.drifting && <Scene theme={theme} />}
      <div className="app-shell">
        <header className="topbar">
          <button
            type="button"
            className="brand"
            title="Close book"
            aria-label="Close book"
            onClick={() => {
              void flush().then((ok) => {
                if (ok) setIsOpen(false)
              })
            }}
          >
            <img className="brand-mark" src="/logo-mark.png" width={30} height={30} alt="" />
            <span aria-hidden="true">{emblem}</span>
            <span className="brand-name">{journalName}</span>
          </button>
          <div className="topbar-tools">
            <button type="button" className="themes-btn" aria-expanded={Boolean(styling)} onClick={() => setStyling(styling ? false : 'themes')}>
              <IconThemes size={17} />
              Themes
            </button>
          </div>
        </header>
        <nav className="ribbon-tabs" aria-label="Journal sections">
          <button
            type="button"
            className={`ribbon-tab small-only ${side === 'right' ? 'active' : ''}`}
            onClick={() => setSide('right')}
            title="Write"
            aria-label="Write"
            aria-pressed={side === 'right'}
          >
            <IconPen size={18} />
            <span className="tab-name" aria-hidden="true">Write</span>
          </button>
          {tabs.map((t) => (
            <button
              key={t.id}
              type="button"
              className={`ribbon-tab ${activeTab === t.id ? 'active' : ''}`}
              onClick={() => switchTab(t.id)}
              title={t.label}
              aria-label={t.label}
              aria-pressed={activeTab === t.id}
            >
              {t.icon}
              <span className="tab-name" aria-hidden="true">{t.label}</span>
            </button>
          ))}
        </nav>

        <div className="book-cover-frame">
          <div className={`book-spread show-${side}`}>
            {/* LEFT PAGE */}
            <aside className="page page-left">
              <WindowBar title={tabs.find((t) => t.id === activeTab)?.label ?? ''} />
              {activeTab === 'goals' && <GoalsPanel journal={journal} today={today} />}

              {activeTab === 'page' && (
                <>
                  <div className="panel-header">
                    <h2 className="panel-title">This Page</h2>
                  </div>

                  {entry ? (
                    <>
                      <div>
                        <p className="big-date">
                          {formatDate(entry.date, { weekday: 'long', month: 'long', day: 'numeric' })}
                        </p>
                        <p className="big-date-sub">
                          {formatDate(entry.date, { year: 'numeric' })}
                        </p>
                      </div>

                      <div>
                        <p className="section-label">Mood</p>
                        <div className="mood-row">
                          {MOODS.map((m) => (
                            <button
                              key={m}
                              type="button"
                              className={`mood-btn ${entry.mood === m ? 'selected' : ''}`}
                              onClick={() => change({ mood: entry.mood === m ? null : m })}
                              aria-pressed={entry.mood === m}
                            >
                              <IconMood mood={m} size={18} />
                              <span>{m}</span>
                            </button>
                          ))}
                        </div>
                      </div>

                      <div>
                        <p className="section-label">Tags</p>
                        {entry.tags.length > 0 && (
                          <div className="tag-list">
                            {entry.tags.map((tag) => (
                              <span key={tag} className="tag-chip">
                                {tag}
                                <button
                                  type="button"
                                  onClick={() => removeTag(tag)}
                                  aria-label={`Remove tag ${tag}`}
                                >
                                  <IconClose size={11} />
                                </button>
                              </span>
                            ))}
                          </div>
                        )}
                        <form
                          className="tag-add-row"
                          onSubmit={(e) => {
                            e.preventDefault()
                            addTag(tagDraft)
                          }}
                        >
                          <input
                            className="field-input"
                            placeholder="Add a tag…"
                            value={tagDraft}
                            onChange={(e) => setTagDraft(e.target.value)}
                          />
                          <button type="submit" className="btn-soft">
                            Add
                          </button>
                        </form>
                        {suggestedTags.length > 0 && (
                          <div className="tag-suggestions">
                            {suggestedTags.map((tag) => (
                              <button
                                key={tag}
                                type="button"
                                className="tag-suggestion"
                                onClick={() => addTag(tag)}
                              >
                                + {tag}
                              </button>
                            ))}
                          </div>
                        )}
                      </div>

                      {entryPhotos.length > 0 && (
                        <div>
                          <p className="section-label">Photos on this page</p>
                          <div className="photo-thumbs">
                            {entryPhotos.map((src, i) => (
                              <img key={`${src}-${i}`} src={src} alt="" className="photo-thumb" />
                            ))}
                          </div>
                        </div>
                      )}

                      <div className="page-meta-footer">
                        <div className="meta-stats">
                          <span>
                            {wordCount} {wordCount === 1 ? 'word' : 'words'}
                          </span>
                          <span className={`save-status ${status}`} role="status">
                            {STATUS_LABEL[status]}
                          </span>
                        </div>
                        <button type="button" className="btn-danger" onClick={() => void handleDeleteEntry()}>
                          <IconTrash size={14} />
                          Delete
                        </button>
                      </div>
                    </>
                  ) : (
                    <div className="muted">
                      <p>No page is open right now.</p>
                      <button type="button" className="btn-primary" onClick={() => void writeOnDate(today)}>
                        <IconPlus size={15} />
                        Write today
                      </button>
                    </div>
                  )}
                </>
              )}

              {activeTab === 'calendar' && (
                <>
                  <div className="panel-header">
                    <h2 className="panel-title">Calendar</h2>
                    <span className="streak-badge">
                      {streak} day streak
                    </span>
                  </div>

                  <div className="cal-header">
                    <button
                      type="button"
                      className="icon-btn"
                      onClick={() => stepMonth(-1)}
                      aria-label="Previous month"
                    >
                      <IconChevronLeft size={16} />
                    </button>
                    <h3 className="cal-month-label">
                      {formatDate(`${calYear}-${String(calMonth + 1).padStart(2, '0')}-01`, {
                        month: 'long',
                        year: 'numeric'
                      })}
                    </h3>
                    <button
                      type="button"
                      className="icon-btn"
                      onClick={() => stepMonth(1)}
                      aria-label="Next month"
                    >
                      <IconChevronRight size={16} />
                    </button>
                  </div>

                  <div>
                    <div className="cal-weekdays">
                      {WEEKDAYS.map((d) => (
                        <span key={d}>{d}</span>
                      ))}
                    </div>
                    <div className="cal-grid">
                      {gridCells.map((iso, idx) => {
                        if (!iso) return <span key={`empty-${idx}`} className="cal-cell empty" />
                        const dayItems = entriesByDate.get(iso) ?? []
                        const dayMood = dayItems.find((i) => i.mood)?.mood
                        const dayNum = Number(iso.slice(8, 10))
                        return (
                          <button
                            key={iso}
                            type="button"
                            className={`cal-cell ${iso === today ? 'today' : ''} ${
                              iso === selectedDate ? 'selected' : ''
                            }`}
                            onClick={() => setSelectedDate(iso)}
                            aria-label={iso}
                          >
                            <span>{dayNum}</span>
                            <span className="cal-cell-dots">
                              {dayItems.length > 0 && (
                                <span
                                  className={`cal-dot ${dayMood ? `mood-${dayMood}` : ''}`}
                                  title={dayMood ? `Mood: ${dayMood}` : 'Has entry'}
                                />
                              )}
                            </span>
                          </button>
                        )
                      })}
                    </div>
                  </div>

                  <div>
                    <div className="panel-header" style={{ marginBottom: 10 }}>
                      <span className="section-label" style={{ margin: 0 }}>
                        {formatDate(selectedDate, { weekday: 'short', month: 'short', day: 'numeric' })}
                      </span>
                      <button
                        type="button"
                        className="btn-primary"
                        onClick={() => void writeOnDate(selectedDate)}
                      >
                        <IconPlus size={14} />
                        Write on this day
                      </button>
                    </div>
                    <div className="day-entries-list">
                      {chosenDayEntries.length === 0 ? (
                        <p className="muted">No entries on this day yet.</p>
                      ) : (
                        chosenDayEntries.map((item) => (
                          <button
                            key={item.id}
                            type="button"
                            className={`entry-card ${entry?.id === item.id ? 'active' : ''}`}
                            onClick={() => void openEntry(item.id)}
                          >
                            <div className="entry-card-top">
                              <span className="entry-card-title">{item.title || 'Untitled page'}</span>
                              {item.mood && <IconMood mood={item.mood} size={15} />}
                            </div>
                            {item.excerpt && <span className="entry-card-excerpt">{item.excerpt}</span>}
                          </button>
                        ))
                      )}
                    </div>
                  </div>
                </>
              )}

              {activeTab === 'search' && (
                <>
                  <div className="panel-header">
                    <h2 className="panel-title">Search</h2>
                  </div>

                  <input
                    className="field-input"
                    type="search"
                    placeholder="Search words in your pages…"
                    value={searchText}
                    onChange={(e) => setSearchText(e.target.value)}
                  />

                  <div className="filter-grid">
                    <select
                      className="field-select"
                      value={searchTag}
                      onChange={(e) => setSearchTag(e.target.value)}
                      aria-label="Filter by tag"
                    >
                      <option value="">All tags</option>
                      {allTags.map((t) => (
                        <option key={t} value={t}>
                          {t}
                        </option>
                      ))}
                    </select>
                    <select
                      className="field-select"
                      value={searchMood}
                      onChange={(e) => setSearchMood(e.target.value as Mood | '')}
                      aria-label="Filter by mood"
                    >
                      <option value="">All moods</option>
                      {MOODS.map((m) => (
                        <option key={m} value={m}>
                          {m}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="search-results">
                    {searchResults.length === 0 ? (
                      <p className="muted">No matching pages found.</p>
                    ) : (
                      searchResults.map((item) => (
                        <button
                          key={item.id}
                          type="button"
                          className={`entry-card ${entry?.id === item.id ? 'active' : ''}`}
                          onClick={() => void openEntry(item.id)}
                        >
                          <div className="entry-card-top">
                            <span className="entry-card-title">{item.title || 'Untitled page'}</span>
                            <span className="entry-card-date">
                              {formatDate(item.date, { month: 'short', day: 'numeric' })}
                            </span>
                          </div>
                          {item.excerpt && <span className="entry-card-excerpt">{item.excerpt}</span>}
                        </button>
                      ))
                    )}
                  </div>
                </>
              )}

              {activeTab === 'templates' && (
                <>
                  <div className="panel-header">
                    <h2 className="panel-title">Templates</h2>
                    <button
                      type="button"
                      className="btn-primary"
                      onClick={() => void handleStartNewTemplate()}
                    >
                      <IconPlus size={14} />
                      New
                    </button>
                  </div>

                  {templateNotice && <p className="backup-status">{templateNotice}</p>}

                  <div className="day-entries-list">
                    {templates.map((t) => (
                      <div key={t.id} className="template-card">
                        <div className="template-card-header">
                          <h3 className="template-name">{t.name}</h3>
                          <span className="template-badge">{t.builtIn ? 'Built-in' : 'Mine'}</span>
                        </div>
                        {t.description && <p className="template-desc">{t.description}</p>}
                        <div className="template-actions">
                          <button
                            type="button"
                            className="btn-primary"
                            onClick={() => void writeOnDate(today, t.id)}
                          >
                            Use today
                          </button>
                          <button
                            type="button"
                            className="btn-soft"
                            onClick={() => void handleDuplicateTemplate(t.id)}
                          >
                            <IconCopy size={13} />
                            Duplicate
                          </button>
                          {!t.builtIn && (
                            <>
                              <button
                                type="button"
                                className="btn-soft"
                                onClick={() => void handleEditTemplate(t)}
                              >
                                Edit
                              </button>
                              <button
                                type="button"
                                className="btn-danger"
                                onClick={() => void handleDeleteTemplate(t.id)}
                              >
                                <IconTrash size={13} />
                              </button>
                            </>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                </>
              )}

              {activeTab === 'history' && (
                <>
                  <div className="panel-header">
                    <h2 className="panel-title">History</h2>
                  </div>

                  {!entry ? (
                    <p className="muted">Open a page to see its saved versions.</p>
                  ) : (
                    <>
                      <form className="named-version-form" onSubmit={(e) => void handleSaveNamedVersion(e)}>
                        <input
                          className="field-input"
                          placeholder="Name this version…"
                          value={versionLabel}
                          onChange={(e) => setVersionLabel(e.target.value)}
                        />
                        <button type="submit" className="btn-primary" disabled={!versionLabel.trim()}>
                          Save
                        </button>
                      </form>

                      {historyNotice && <p className="backup-status">{historyNotice}</p>}

                      <div className="version-list">
                        {versions.length === 0 ? (
                          <p className="muted">No previous versions saved yet.</p>
                        ) : (
                          versions.map((v) => (
                            <button
                              key={v.id}
                              type="button"
                              className={`version-item ${selectedVersion?.id === v.id ? 'selected' : ''}`}
                              onClick={() => void handleSelectVersion(v)}
                            >
                              <div className="version-item-top">
                                <span>{v.label || `Version ${v.number} (${v.kind})`}</span>
                              </div>
                              <span className="version-item-time">{formatTimestamp(v.updatedAt)}</span>
                            </button>
                          ))
                        )}
                      </div>
                    </>
                  )}
                </>
              )}

              {activeTab === 'backup' && (
                <>
                  <div className="panel-header">
                    <h2 className="panel-title">Backup</h2>
                  </div>

                  <div className="backup-box">
                    <p className="backup-note">
                      Your journals exist only on this computer. There is no cloud sync or account, so saving a
                      backup copy occasionally keeps your writing safe.
                    </p>
                    <p className="backup-note">
                      A backup holds all your journals. Opening one adds any pages that are not already here. It never replaces or deletes
                      your existing pages.
                    </p>
                    <button type="button" className="btn-primary" onClick={() => void handleExport()}>
                      <IconBackup size={15} />
                      Save a backup
                    </button>
                    <button type="button" className="btn-soft" onClick={() => importInput.current?.click()}>
                      Open a backup
                    </button>
                    <input
                      ref={importInput}
                      type="file"
                      accept=".zip"
                      hidden
                      aria-label="Backup file"
                      onChange={(e) => {
                        const file = e.target.files?.[0]
                        e.target.value = ''
                        if (file) void handleImport(file)
                      }}
                    />
                    {backupNotice && <p className="backup-status">{backupNotice}</p>}
                    {backupError && (
                      <div className="inline-error" role="alert">
                        <span>{backupError}</span>
                      </div>
                    )}
                  </div>
                </>
              )}
            </aside>

            {/* CENTRAL SPINE */}
            <div className="spine" aria-hidden="true" />

            {/* RIGHT PAGE */}
            <section
              key={editingTemplate ? `tpl-${editingTemplate.key}` : selectedVersion ? `ver-${selectedVersion.id}` : `entry-${turnKey}`}
              className="page page-right page-turn"
            >
              <WindowBar title={editingTemplate?.name || entry?.title || 'Diary'} />
              {editingTemplate ? (
                <>
                  <div className="right-topbar">
                    <span className="right-date-note">
                      {editingTemplate.id ? 'Editing template' : 'New template'}
                    </span>
                    <div style={{ display: 'flex', gap: 8 }}>
                      <button
                        type="button"
                        className="btn-soft"
                        onClick={() => {
                          setEditingTemplate(null)
                          setTemplateNotice(null)
                          setSide('left')
                        }}
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        className="btn-primary"
                        onClick={() => void handleSaveTemplate()}
                      >
                        Save template
                      </button>
                    </div>
                  </div>
                  <input
                    className="entry-title-input"
                    placeholder="Template name…"
                    value={editingTemplate.name}
                    onChange={(e) =>
                      setEditingTemplate((prev) => (prev ? { ...prev, name: e.target.value } : null))
                    }
                  />
                  <input
                    className="field-input"
                    style={{ marginBottom: 12 }}
                    placeholder="Short description (optional)"
                    value={editingTemplate.description}
                    onChange={(e) =>
                      setEditingTemplate((prev) => (prev ? { ...prev, description: e.target.value } : null))
                    }
                  />
                  <JournalEditor
                    key={`tpl-ed-${editingTemplate.key}`}
                    content={editingTemplate.content}
                    placeholder="Write the prompts or layout for this template…"
                    onChange={(doc) =>
                      setEditingTemplate((prev) => (prev ? { ...prev, content: doc } : null))
                    }
                  />
                </>
              ) : selectedVersion && entry ? (
                <>
                  <div className="version-preview-banner">
                    <div>
                      <strong>
                        {selectedVersion.label || `Version ${selectedVersion.number}`}
                      </strong>
                      <div className="version-item-time">
                        {formatTimestamp(selectedVersion.updatedAt)} · Read-only
                      </div>
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                      <div className="segmented" role="tablist">
                        <button
                          type="button"
                          className={historyView === 'as-it-was' ? 'active' : ''}
                          onClick={() => setHistoryView('as-it-was')}
                        >
                          As it was
                        </button>
                        <button
                          type="button"
                          className={historyView === 'changes-since' ? 'active' : ''}
                          onClick={() => setHistoryView('changes-since')}
                        >
                          Changes since
                        </button>
                      </div>
                      <button
                        type="button"
                        className="btn-primary"
                        onClick={() => void handleRestoreVersion()}
                      >
                        Restore this version
                      </button>
                      <button
                        type="button"
                        className="btn-soft"
                        onClick={() => setSelectedVersion(null)}
                      >
                        Back
                      </button>
                    </div>
                  </div>

                  {historyView === 'as-it-was' ? (
                    <>
                      <h2 className="entry-title-input" style={{ borderBottomColor: 'transparent', marginBottom: 4 }}>
                        {selectedVersion.title || 'Untitled page'}
                      </h2>
                      <JournalEditor
                        key={`ver-ro-${selectedVersion.id}`}
                        content={selectedVersion.content}
                        editable={false}
                      />
                    </>
                  ) : (
                    <div className="diff-view">
                      {diffParts.map((part, i) =>
                        part.added ? (
                          <ins key={i} className="diff-added">
                            {part.value}
                          </ins>
                        ) : part.removed ? (
                          <del key={i} className="diff-removed">
                            {part.value}
                          </del>
                        ) : (
                          <span key={i}>{part.value}</span>
                        )
                      )}
                    </div>
                  )}
                </>
              ) : entry ? (
                <>
                  <div className="right-topbar">
                    <div className="page-turner">
                      <button
                        type="button"
                        className="icon-btn"
                        disabled={!previousPage}
                        onClick={() => void turnPage(previousPage)}
                        title="Earlier page (Alt+Left)"
                        aria-label="Earlier page"
                      >
                        <IconChevronLeft size={16} />
                      </button>
                      <span className="right-date-note">
                        <span className="date-long">
                          {formatDate(entry.date, { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' })}
                        </span>
                        <span className="date-short">
                          {formatDate(entry.date, { weekday: 'short', month: 'short', day: 'numeric' })}
                        </span>
                      </span>
                      <button
                        type="button"
                        className="icon-btn"
                        disabled={!nextPage}
                        onClick={() => void turnPage(nextPage)}
                        title="Later page (Alt+Right)"
                        aria-label="Later page"
                      >
                        <IconChevronRight size={16} />
                      </button>
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                      <span className={`save-status ${status}`} role="status">
                        {STATUS_LABEL[status]}
                      </span>
                      <button
                        type="button"
                        className="btn-soft"
                        onClick={() => void writeOnDate(addDays(today, 0))}
                        title="New page for today"
                      >
                        <IconPlus size={14} />
                        New page
                      </button>
                    </div>
                  </div>

                  {status === 'conflict' && (
                    <div className="conflict-banner" role="alert">
                      <span>This page was changed elsewhere. Which version do you want to keep?</span>
                      <div style={{ display: 'flex', gap: 6 }}>
                        <button type="button" className="btn-soft" onClick={() => resolveConflict('other')}>
                          Load other
                        </button>
                        <button type="button" className="btn-primary" onClick={() => resolveConflict('mine')}>
                          Keep mine
                        </button>
                      </div>
                    </div>
                  )}

                  <PageDecor theme={theme} date={entry.date} />

                  <input
                    className="entry-title-input"
                    placeholder="Title this page…"
                    value={entry.title}
                    onChange={(e) => change({ title: e.target.value })}
                  />

                  <JournalEditor
                    key={`${entry.id}-${generation}`}
                    content={entry.content}
                    onChange={(doc) => change({ content: doc })}
                    onBusy={onBusy}
                  />
                </>
              ) : (
                <div className="right-empty">
                  <h2>Ready for a new page</h2>
                  <p>Pick an entry from the calendar or search, or start writing for today.</p>
                  <button type="button" className="btn-primary" onClick={() => void writeOnDate(today)}>
                    <IconPlus size={15} />
                    Write today
                  </button>
                </div>
              )}
            </section>
          </div>
        </div>
      </div>
      {studio}

      {failureToast}

      {deletedUndo && !failure && (
        <div className="toast" role="status">
          <span>Deleted “{deletedUndo.title}”.</span>
          <button type="button" onClick={() => void handleUndoDelete()}>
            Undo
          </button>
        </div>
      )}
      {opening && <Opening spot={opening} theme={theme} name={journalName} emblem={emblem} onDone={endOpening} />}
    </main>
  )
}
