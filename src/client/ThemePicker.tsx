import { useEffect, useRef, useState, type CSSProperties } from 'react'
import type { Journal } from '../shared/types'
import { IconClose } from './icons'
import {
  applyPersonal,
  deskOf,
  dress,
  findTheme,
  FONTS,
  LAYOUTS,
  SIZES,
  THEMES,
  titleOf,
  type Changes,
  type FontId,
  type Layout,
  type Look,
  type PaperStyle,
  type Personal,
  type Theme
} from './themes'

const LOOKS: Record<Look, string> = {
  classic: 'Classic',
  cartoon: 'Cartoon',
  retro: 'Retro',
  notebook: 'Notebook',
  planner: 'Planner'
}
const PAPERS: Record<PaperStyle, string> = { ruled: 'Lines', dots: 'Dots', grid: 'Squares', plain: 'Plain', music: 'Music' }
const SIZE_NAMES: Record<keyof typeof SIZES, string> = { small: 'Small', medium: 'Medium', large: 'Large', huge: 'Extra large' }
const EMBLEMS = ['🥀', '🌙', '🌊', '🍄', '🦋', '🐱', '☕', '🎧', '✈️', '⭐', '💌', '📚']

/** Small things drifting over the desk, behind the pages. */
export function Scene({ theme }: { theme: Theme }) {
  if (!theme.motifs.length) return null
  return (
    <div className={`scene ${theme.drift}`} aria-hidden="true">
      {Array.from({ length: 16 }, (_, i) => {
        const style = {
          left: `${(i * 37 + 4) % 97}%`,
          '--top': `${(i * 53 + 6) % 92}%`,
          fontSize: 15 + ((i * 7) % 16),
          animationDuration: `${16 + ((i * 5) % 13)}s`,
          animationDelay: `${-((i * 11) % 29)}s`
        } as CSSProperties
        return (
          <span key={i} style={style}>
            {theme.motifs[i % theme.motifs.length]}
          </span>
        )
      })}
    </div>
  )
}

/** The whole screen in miniature, so the arrangement shows as well as the colours. */
function Miniature({ theme, layout = theme.layout }: { theme: Theme; layout?: Layout }) {
  const colors = {
    background: deskOf(theme),
    '--m-cover': theme.cover,
    '--m-foil': theme.foil,
    '--m-paper': theme.paper,
    '--m-accent': theme.accent,
    '--m-heading': theme.heading,
    fontFamily: FONTS[theme.hand].css
  } as CSSProperties
  return (
    <span className="mini" data-layout={layout} data-look={theme.look ?? 'classic'} style={colors} aria-hidden="true">
      <i className="mini-nav" />
      <i className="mini-side" />
      <i className="mini-page">Aa</i>
    </span>
  )
}

function Choices<T extends string>({
  label,
  options,
  value,
  onPick,
  render
}: {
  label: string
  options: Record<T, string>
  value: T
  onPick: (value: T) => void
  render?: (value: T) => React.ReactNode
}) {
  return (
    <section className="studio-section">
      <h3 className="section-label">{label}</h3>
      <div className={render ? 'choice-grid' : 'choice-row'} role="group" aria-label={label}>
        {(Object.keys(options) as T[]).map((id) => (
          <button key={id} type="button" className="choice" aria-pressed={id === value} onClick={() => onPick(id)}>
            {render?.(id)}
            {options[id]}
          </button>
        ))}
      </div>
    </section>
  )
}

interface Props {
  /** The journal this style is kept for. */
  journal: Journal
  startOn: 'themes' | 'yours'
  onTitle: (title: { name: string; emblem: string }) => void
  personal: Personal
  onChange: (next: Personal) => void
  onClose: () => void
}

/** Choosing a theme and making it your own. It sits beside the page, so every change shows at once. */
export function ThemePicker({ journal, startOn, onTitle, personal, onChange, onClose }: Props) {
  const [tab, setTab] = useState(startOn)
  const [look, setLook] = useState<Look | 'all'>('all')
  const panel = useRef<HTMLElement>(null)
  const name = useRef<HTMLInputElement>(null)
  const theme = findTheme(personal.themeId)
  const changes = personal.changes[theme.id] ?? {}
  const shown = dress(theme, changes)

  // Renaming goes straight to the name.
  useEffect(() => (startOn === 'yours' ? name : panel).current?.focus(), [])

  const save = (next: Partial<Personal>) => {
    const all = { ...personal, ...next }
    applyPersonal(all, journal.id)
    onChange(all)
  }
  const pick = (id: string) => save({ themeId: id })
  const alter = (part: Changes) => save({ changes: { ...personal.changes, [theme.id]: { ...changes, ...part } } })
  const reset = () => {
    const { [theme.id]: _dropped, ...others } = personal.changes
    save({ changes: others })
  }
  const surprise = () => {
    const others = THEMES.filter((t) => t.id !== theme.id)
    pick(others[Math.floor(Math.random() * others.length)].id)
  }

  const fontPicker = (label: string, value: FontId, onPick: (font: FontId) => void) => (
    <section className="studio-section">
      <h3 className="section-label">{label}</h3>
      <div className="font-grid" role="group" aria-label={label}>
        {(Object.keys(FONTS) as FontId[]).map((id) => (
          <button key={id} type="button" className="choice font-choice" aria-pressed={id === value} onClick={() => onPick(id)}>
            <span style={{ fontFamily: FONTS[id].css }} aria-hidden="true">
              Dear diary
            </span>
            <small>{FONTS[id].name}</small>
          </button>
        ))}
      </div>
    </section>
  )

  const colors: [label: string, value: string, part: 'cover' | 'paper' | 'accent' | 'desk'][] = [
    ['Cover and buttons', shown.cover, 'cover'],
    ['Paper', shown.paper, 'paper'],
    ['Accent', shown.accent, 'accent'],
    ['Background', changes.desk ?? shown.desk[0], 'desk']
  ]

  return (
    <aside
      ref={panel}
      className="studio"
      role="dialog"
      aria-label="Themes and style"
      tabIndex={-1}
      onKeyDown={(e) => e.key === 'Escape' && onClose()}
    >
      <div className="studio-head">
        <div className="segmented" role="tablist" aria-label="Themes and style">
          <button type="button" role="tab" aria-selected={tab === 'themes'} className={tab === 'themes' ? 'active' : ''} onClick={() => setTab('themes')}>
            All themes
          </button>
          <button type="button" role="tab" aria-selected={tab === 'yours'} className={tab === 'yours' ? 'active' : ''} onClick={() => setTab('yours')}>
            Make it yours
          </button>
        </div>
        <button type="button" className="btn-soft" onClick={onClose}>
          <IconClose size={14} />
          Done
        </button>
      </div>

      <div className="studio-body" key={tab}>
        {tab === 'themes' ? (
          <>
            <div className="choice-row">
              <button type="button" className="choice" aria-pressed={look === 'all'} onClick={() => setLook('all')}>
                All
              </button>
              {(Object.keys(LOOKS) as Look[]).map((id) => (
                <button key={id} type="button" className="choice" aria-pressed={look === id} onClick={() => setLook(id)}>
                  {LOOKS[id]}
                </button>
              ))}
              <button type="button" className="choice" onClick={surprise}>
                Surprise me
              </button>
            </div>
            <div className="theme-grid">
              {THEMES.filter((t) => look === 'all' || (t.look ?? 'classic') === look).map((t) => (
                <button
                  key={t.id}
                  type="button"
                  className={`theme-card ${t.id === theme.id ? 'active' : ''}`}
                  aria-pressed={t.id === theme.id}
                  onClick={() => pick(t.id)}
                >
                  <Miniature theme={dress(t, personal.changes[t.id])} />
                  <span className="theme-name">{t.name}</span>
                  <span className="theme-mood">{t.mood}</span>
                </button>
              ))}
            </div>
          </>
        ) : (
          <>
            <p className="muted studio-note">
              Changing <strong>{theme.name}</strong>. Each theme keeps its own changes.
            </p>
            <Choices
              label="Layout"
              options={LAYOUTS}
              value={shown.layout}
              onPick={(layout) => alter({ layout })}
              render={(layout) => <Miniature theme={shown} layout={layout} />}
            />
            {fontPicker('Writing font', shown.writing, (writing) => alter({ writing }))}
            {fontPicker('Heading font', shown.hand, (hand) => alter({ hand }))}
            <Choices label="Text size" options={SIZE_NAMES} value={personal.size} onPick={(size) => save({ size })} />
            <Choices label="Paper pattern" options={PAPERS} value={shown.style} onPick={(style) => alter({ style })} />
            <section className="studio-section">
              <h3 className="section-label">Colours</h3>
              <div className="color-grid">
                {colors.map(([label, value, part]) => (
                  <label key={part} className="color-choice">
                    <input type="color" value={value} onChange={(e) => alter({ [part]: e.target.value })} />
                    {label}
                  </label>
                ))}
              </div>
            </section>
            <section className="studio-section">
              <h3 className="section-label">Cover</h3>
              <input
                ref={name}
                className="field-input"
                aria-label="Journal name"
                placeholder={titleOf({ ...journal, name: '' })}
                maxLength={40}
                value={journal.name}
                onChange={(e) => onTitle({ name: e.target.value, emblem: journal.emblem })}
              />
              <div className="choice-row" role="group" aria-label="Cover picture">
                {EMBLEMS.map((emblem) => (
                  <button
                    key={emblem}
                    type="button"
                    className="choice emblem-choice"
                    aria-pressed={journal.emblem === emblem}
                    onClick={() => onTitle({ name: journal.name, emblem: journal.emblem === emblem ? '' : emblem })}
                  >
                    {emblem}
                  </button>
                ))}
              </div>
            </section>
            <label className="studio-check">
              <input type="checkbox" checked={personal.drifting} onChange={(e) => save({ drifting: e.target.checked })} />
              Little things drifting in the background
            </label>
            <button type="button" className="btn-soft" disabled={!Object.keys(changes).length} onClick={reset}>
              Put {theme.name} back as it was
            </button>
          </>
        )}
      </div>
    </aside>
  )
}
