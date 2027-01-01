import { useEffect, useRef, useState } from 'react'
import { KINDS } from '../shared/goals'
import { JOURNAL_KINDS, MAIN_JOURNAL, type Journal, type JournalKind } from '../shared/types'
import { api, errorText } from './api'
import { App } from './App'
import type { Shelf } from './ShelfRow'
import { applyPersonal, forgetOldTitle, oldTitle, storedPersonal, titleOf } from './themes'

const SHELF_KEY = 'journal-shelf'
const OPEN_KEY = 'journal-open'
const FIRST: Journal = { id: MAIN_JOURNAL, name: '', emblem: '', kind: 'diary', createdAt: 0 }

/** The shelf as it last was, so the right cover shows before the server has answered. */
function rememberedShelf(): Journal[] {
  try {
    const shelf = JSON.parse(localStorage.getItem(SHELF_KEY) ?? '[]') as Journal[]
    return shelf.length ? shelf : [FIRST]
  } catch {
    return [FIRST]
  }
}

const remember = (key: string, value: string): void => {
  try {
    localStorage.setItem(key, value)
  } catch {
    // Only a convenience; the server has the journals.
  }
}

export function lastJournal(): Journal {
  const shelf = rememberedShelf()
  return shelf.find((j) => j.id === localStorage.getItem(OPEN_KEY)) ?? shelf[0]
}

/** Holds the journals. Each one gets a fresh `App`, so nothing of one can show up in another. */
export function Library() {
  const [journals, setJournals] = useState(rememberedShelf)
  const [open, setOpen] = useState(() => lastJournal().id)
  const [picked, setPicked] = useState(false)
  const [making, setMaking] = useState(false)
  const [removed, setRemoved] = useState<Journal | null>(null)
  /** Renames are sent one after another, so the last letter typed wins. */
  const sending = useRef<Promise<unknown>>(Promise.resolve())
  const journal = journals.find((j) => j.id === open) ?? journals[0]

  const show = (list: Journal[]) => {
    remember(SHELF_KEY, JSON.stringify(list))
    setJournals(list)
  }

  const pickFrom = (list: Journal[], id: string) => {
    const next = list.find((j) => j.id === id) ?? list[0]
    remember(OPEN_KEY, next.id)
    applyPersonal(storedPersonal(next))
    setPicked(true)
    setOpen(next.id)
  }

  const refresh = async () => {
    const list = await api.listJournals()
    show(list)
    if (!list.some((j) => j.id === open)) pickFrom(list, MAIN_JOURNAL)
  }

  useEffect(() => {
    const start = async () => {
      // The name and picture used to be kept in the browser.
      const old = oldTitle()
      if (old) {
        const main = (await api.listJournals()).find((j) => j.id === MAIN_JOURNAL)
        if (main && !main.name && !main.emblem) await api.updateJournal(MAIN_JOURNAL, old)
        forgetOldTitle()
      }
      await refresh()
    }
    void start()
  }, [])

  useEffect(() => {
    if (!removed) return
    const timer = window.setTimeout(() => setRemoved(null), 12_000)
    return () => window.clearTimeout(timer)
  }, [removed])

  const shelf: Shelf = {
    journals,
    refresh,
    pick: (id) => id !== journal.id && pickFrom(journals, id),
    startNew: () => setMaking(true),
    retitle: (title) => {
      show(journals.map((j) => (j.id === journal.id ? { ...j, ...title } : j)))
      const send = () => api.updateJournal(journal.id, title)
      sending.current = sending.current.then(send, send)
    },
    remove: async () => {
      await api.deleteJournal(journal.id)
      setRemoved(journal)
      const left = journals.filter((j) => j.id !== journal.id)
      show(left)
      pickFrom(left, MAIN_JOURNAL)
    }
  }

  const create = async (kind: JournalKind, name: string) => {
    const made = await api.createJournal(kind, name)
    const list = await api.listJournals()
    show(list)
    setMaking(false)
    pickFrom(list, made.id)
  }

  const putBack = async () => {
    if (!removed) return
    await api.undeleteJournal(removed.id)
    const list = await api.listJournals()
    show(list)
    setRemoved(null)
  }

  return (
    <>
      <App key={journal.id} journal={journal} shelf={shelf} picked={picked} />
      {making && <NewJournal onMake={create} onClose={() => setMaking(false)} />}
      {removed && (
        <div className="toast" role="status">
          <span>Deleted “{titleOf(removed)}”.</span>
          <button type="button" onClick={() => void putBack()}>
            Undo
          </button>
        </div>
      )}
    </>
  )
}

function NewJournal({ onMake, onClose }: { onMake: (kind: JournalKind, name: string) => Promise<void>; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null)
  const [kind, setKind] = useState<JournalKind>('diary')
  const [name, setName] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const chosen = KINDS[kind]

  useEffect(() => dialog.current?.showModal(), [])

  const make = async (event: React.FormEvent) => {
    event.preventDefault()
    if (busy) return
    setBusy(true)
    try {
      await onMake(kind, name)
    } catch (err) {
      setError(errorText(err))
      setBusy(false)
    }
  }

  return (
    <dialog ref={dialog} className="new-journal" aria-labelledby="new-journal-title" onClose={onClose}>
      <form onSubmit={(event) => void make(event)}>
        <h2 id="new-journal-title" className="panel-title">New journal</h2>
        <div className="kind-grid" role="radiogroup" aria-label="Kind of journal">
          {JOURNAL_KINDS.map((id) => (
            <label key={id} className="kind-card">
              <input type="radio" name="kind" value={id} checked={kind === id} onChange={() => setKind(id)} />
              <span className="kind-emblem" aria-hidden="true">{KINDS[id].emblem}</span>
              <strong>{KINDS[id].name}</strong>
              <small>{KINDS[id].about}</small>
            </label>
          ))}
        </div>
        <p className="muted kind-note">
          {kind === 'diary'
            ? 'Its pages, calendar, tags and theme are kept apart from your other journals.'
            : chosen.starters.length
              ? `Tracks goals next to your pages. Starts with: ${chosen.starters.map((g) => g.name.toLowerCase()).join(', ')}. You can change these.`
              : 'Tracks goals next to your pages. You choose what to count.'}
        </p>
        <input
          className="field-input"
          aria-label="Name of the new journal"
          placeholder={chosen.name}
          maxLength={40}
          value={name}
          onChange={(event) => setName(event.target.value)}
        />
        {error && <p className="inline-error" role="alert">{error}</p>}
        <div className="dialog-actions">
          <button type="button" className="btn-soft" onClick={() => dialog.current?.close()}>Cancel</button>
          <button type="submit" className="btn-primary" disabled={busy}>Make journal</button>
        </div>
      </form>
    </dialog>
  )
}
