import { useEffect, type CSSProperties } from 'react'
import { JOURNAL_NAME, type Theme } from './themes'

/** Where the closed book was on screen when it was tapped. */
export interface CoverSpot {
  x: number
  y: number
  width: number
  height: number
}

const STICKERS = ['rocket', 'star', 'butterfly', 'balloon', 'heart', 'cat', 'rainbow', 'music', 'ghost', 'flower']
const PIECES = 22
const LEAVES = [0, 1, 2, 3, 4]
/** A little longer than the last piece in opening.css takes to fall. */
const LASTS = 2100

const Logo = ({ alt }: { alt: string }) => (
  <img className="cover-logo" src="/logo.webp" width={880} height={402} alt={alt} draggable={false} />
)

/** The logo is the title until the journal has a name of its own; then it moves to the foot of the cover. */
export function CoverFace({ name, emblem }: { name: string; emblem: string }) {
  const unnamed = name === JOURNAL_NAME
  return (
    <>
      <span className="cover-spine-band" aria-hidden="true" />
      <div className="cover-frame">
        <div className="cover-ornament" aria-hidden="true" />
        <span className="cover-emblem" aria-hidden="true">{emblem}</span>
        <h1 className="cover-title">{unnamed ? <Logo alt={name} /> : name}</h1>
        <p className="cover-subtitle">Your digital companion</p>
        {unnamed ? <div className="cover-ornament" aria-hidden="true" /> : <Logo alt="" />}
      </div>
      <span className="cover-ribbon" aria-hidden="true" />
    </>
  )
}

/**
 * The cover wobbles, swings open and throws out stickers, over the real book, which is already loading
 * underneath. A click or a key ends it early. `onDone` must keep its identity between renders.
 */
export function Opening({ spot, theme, name, emblem, onDone }: {
  spot: CoverSpot
  theme: Theme
  name: string
  emblem: string
  onDone: () => void
}) {
  useEffect(() => {
    const timer = window.setTimeout(onDone, LASTS)
    window.addEventListener('keydown', onDone)
    return () => {
      window.clearTimeout(timer)
      window.removeEventListener('keydown', onDone)
    }
  }, [onDone])

  const charms = [emblem, ...theme.motifs]
  return (
    <div className="opening" aria-hidden="true" style={{ '--at-x': `${spot.x}px`, '--at-y': `${spot.y}px` } as CSSProperties}>
      <div className="opening-rays" />
      <div className="opening-book" style={{ width: spot.width, height: spot.height }}>
        <div className="opening-back" />
        {LEAVES.map((i) => <div key={i} className="opening-leaf" style={{ '--i': i } as CSSProperties} />)}
        <div className="opening-cover">
          <div className="closed-book"><CoverFace name={name} emblem={emblem} /></div>
          <div className="opening-lining" />
        </div>
      </div>
      {Array.from({ length: PIECES }, (_, i) => {
        const angle = (i / PIECES) * Math.PI * 2
        const reach = 0.62 + ((i * 7) % 10) / 24
        const style = {
          '--x': `${(Math.cos(angle) * reach * 46).toFixed(1)}vw`,
          '--y': `${(Math.sin(angle) * reach * 40 - 10).toFixed(1)}vh`,
          '--spin': `${((i * 97) % 500) - 250}deg`,
          '--size': `${34 + ((i * 11) % 34)}px`,
          animationDelay: `${560 + ((i * 5) % 9) * 32}ms`
        } as CSSProperties
        return (
          <span key={i} className="opening-piece" style={style}>
            {i % 2 ? charms[(i >> 1) % charms.length] : <img src={`/stickers/${STICKERS[(i >> 1) % STICKERS.length]}.svg`} alt="" />}
          </span>
        )
      })}
      {/* The second click of a double click must not end it, or land on the page below. */}
      <div className="opening-skip" onClick={(event) => event.detail < 2 && onDone()} />
    </div>
  )
}
