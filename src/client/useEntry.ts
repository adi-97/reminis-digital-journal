import { useCallback, useEffect, useRef, useState } from 'react'
import type { Entry, EntryBody } from '../shared/types'
import { api } from './api'

export type SaveStatus = 'saved' | 'waiting' | 'saving' | 'failed' | 'conflict'

const SAVE_DELAY = 1500
const RETRY_DELAY = 5000

const bodyOf = ({ title, content, mood, tags }: EntryBody): EntryBody => ({ title, content, mood, tags })

/**
 * Holds the open entry and saves it shortly after typing stops. `onSaved` must be a stable function.
 * Await `flush()` before leaving a page, and stay on it if the result is false.
 */
export function useEntry(onSaved: () => void) {
  const [entry, setEntry] = useState<Entry | null>(null)
  const [status, setStatus] = useState<SaveStatus>('saved')
  // Changes when content is replaced from outside. Use it in the editor's key so it starts again.
  const [generation, setGeneration] = useState(0)
  const live = useRef<Entry | null>(null)
  const dirty = useRef(false)
  const conflict = useRef<Entry | null>(null)
  const timer = useRef<number | undefined>(undefined)
  const saving = useRef<Promise<boolean> | null>(null)
  // Goes up with every load, so a save that finishes late cannot touch the page opened after it.
  const session = useRef(0)

  const load = useCallback((next: Entry | null) => {
    window.clearTimeout(timer.current)
    const previous = live.current
    const pending = saving.current
    // Words typed while the next page was still on its way belong to the page being left.
    if (previous && dirty.current && !conflict.current && previous.id !== next?.id) {
      void (async () => {
        await pending
        const stored = await api.getEntry(previous.id)
        if (!stored) return
        await api.saveEntry(previous.id, stored.revision, bodyOf(previous))
        onSaved()
      })()
    }
    session.current++
    saving.current = null
    live.current = next
    dirty.current = false
    conflict.current = null
    setEntry(next)
    setStatus('saved')
    setGeneration((n) => n + 1)
  }, [onSaved])

  const flush = useCallback((): Promise<boolean> => {
    window.clearTimeout(timer.current)
    if (saving.current) return saving.current
    const started = session.current
    const run = async (): Promise<boolean> => {
      while (dirty.current && live.current) {
        if (conflict.current) return false
        const { id, revision } = live.current
        dirty.current = false
        setStatus('saving')
        try {
          const result = await api.saveEntry(id, revision, bodyOf(live.current))
          if (session.current !== started) return true
          if (!result.ok) {
            dirty.current = true
            conflict.current = result.current
            setStatus('conflict')
            return false
          }
          live.current = { ...live.current, revision: result.entry.revision }
        } catch (error) {
          if (session.current !== started) throw error
          dirty.current = true
          setStatus('failed')
          timer.current = window.setTimeout(() => void flush(), RETRY_DELAY)
          return false
        }
        setStatus('saved')
        onSaved()
      }
      return true
    }
    const pending = run().finally(() => {
      if (saving.current === pending) saving.current = null
    })
    saving.current = pending
    return pending
  }, [onSaved])

  const change = useCallback(
    (part: Partial<EntryBody>) => {
      if (!live.current) return
      live.current = { ...live.current, ...part }
      dirty.current = true
      setEntry(live.current)
      if (conflict.current) return
      setStatus('waiting')
      window.clearTimeout(timer.current)
      timer.current = window.setTimeout(() => void flush(), SAVE_DELAY)
    },
    [flush]
  )

  const resolveConflict = useCallback(
    (keep: 'mine' | 'other') => {
      const other = conflict.current
      if (!other || !live.current) return
      if (keep === 'other') return load(other)
      live.current = { ...live.current, revision: other.revision }
      conflict.current = null
      void flush()
    },
    [flush, load]
  )

  // Save when the tab is hidden, and have the browser ask before closing on unsaved writing.
  useEffect(() => {
    const onHide = (): void => {
      if (document.visibilityState === 'hidden') void flush()
    }
    const onLeave = (event: BeforeUnloadEvent): void => {
      if (!dirty.current && !saving.current) return
      void flush()
      event.preventDefault()
    }
    document.addEventListener('visibilitychange', onHide)
    window.addEventListener('beforeunload', onLeave)
    return () => {
      document.removeEventListener('visibilitychange', onHide)
      window.removeEventListener('beforeunload', onLeave)
    }
  }, [flush])

  return { entry, status, generation, load, change, flush, resolveConflict }
}
