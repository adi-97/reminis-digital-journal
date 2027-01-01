import { addDays, formatDate } from '../shared/dates'
import type { Theme } from './themes'

const DAY_KEYS = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'] as const
const DAY_SHORT = ['M', 'T', 'W', 'T', 'F', 'S', 'S']

/** Index of the weekday starting on Monday (0 = Mon, 6 = Sun), calculated in UTC. */
function mondayIndex(iso: string): number {
  const day = new Date(`${iso}T00:00:00Z`).getUTCDay()
  return (day + 6) % 7
}

/** Extra decoration a look puts above the title, such as a planner's day header. */
export function PageDecor({ theme, date }: { theme: Theme; date: string }) {
  const look = theme.look ?? 'classic'

  if (look === 'planner') {
    const idx = mondayIndex(date)
    const dayKey = DAY_KEYS[idx]
    const monday = addDays(date, -idx)
    const dayNum = formatDate(date, { day: 'numeric' })
    const weekday = formatDate(date, { weekday: 'long' })
    const month = formatDate(date, { month: 'long' })

    return (
      <div className="page-decor planner-decor" data-day={dayKey} aria-hidden="true">
        <span className="planner-washi" />
        <div className="planner-day-left">
          <span className="planner-day-num">{dayNum}</span>
          <div className="planner-day-labels">
            <span className="planner-weekday">{weekday}</span>
            <span className="planner-month">{month}</span>
          </div>
        </div>
        <div className="planner-week-strip">
          {DAY_SHORT.map((letter, i) => {
            const iso = addDays(monday, i)
            const active = i === idx
            return (
              <span key={iso} className={`planner-week-cell ${active ? 'today' : ''}`}>
                <span className="planner-week-letter">{letter}</span>
                <span className="planner-week-date">{Number(iso.slice(8, 10))}</span>
              </span>
            )
          })}
        </div>
      </div>
    )
  }

  if (look === 'retro' && theme.id === 'retro-cassette') {
    return (
      <div className="page-decor cassette-label" aria-hidden="true">
        <span>SIDE A</span>
        <span className="cassette-window">
          <span />
          <span />
        </span>
        <span>{formatDate(date, { day: 'numeric', month: 'short' })}</span>
      </div>
    )
  }

  if (look === 'retro' && theme.id === 'retro-terminal') {
    return (
      <div className="page-decor retro-term-bar" aria-hidden="true">
        <span>C:\DIARY\{date}.LOG</span>
        <span>[REC]</span>
      </div>
    )
  }

  return null
}
