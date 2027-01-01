import { useEffect, useRef, type CSSProperties } from 'react'
import type { Journal } from '../shared/types'
import { IconPlus } from './icons'
import { dress, findTheme, storedPersonal, titleOf } from './themes'

/** What the app can do with the journals around the open one. */
export interface Shelf {
  journals: Journal[]
  pick: (id: string) => void
  startNew: () => void
  retitle: (title: { name: string; emblem: string }) => void
  remove: () => Promise<void>
  refresh: () => Promise<void>
}

/** The journals standing side by side, each in its own colours. */
export function ShelfRow({ shelf, open }: { shelf: Shelf; open: string }) {
  const row = useRef<HTMLElement>(null)
  useEffect(() => {
    row.current?.querySelector('[aria-pressed="true"]')?.scrollIntoView({ block: 'nearest', inline: 'center' })
  }, [])
  return (
    <nav ref={row} className="shelf" aria-label="Your journals">
      {shelf.journals.map((journal) => {
        const personal = storedPersonal(journal)
        const theme = dress(findTheme(personal.themeId), personal.changes[personal.themeId])
        return (
          <button
            key={journal.id}
            type="button"
            className="shelf-book"
            aria-pressed={journal.id === open}
            title={titleOf(journal)}
            style={{ '--b-cover': theme.cover, '--b-foil': theme.foil } as CSSProperties}
            onClick={() => shelf.pick(journal.id)}
          >
            <span aria-hidden="true">{journal.emblem || theme.motifs[0] || '✦'}</span>
            <span className="shelf-name">{titleOf(journal)}</span>
          </button>
        )
      })}
      <button type="button" className="shelf-book shelf-new" onClick={shelf.startNew}>
        <IconPlus size={18} />
        <span className="shelf-name">New journal</span>
      </button>
    </nav>
  )
}
