/** Helpers for calendar dates written YYYY-MM-DD. Arithmetic is in UTC so clock changes cannot skip a day. */

export function toIso(date: Date): string {
  const pad = (n: number): string => String(n).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
}

export function addDays(iso: string, days: number): string {
  const date = new Date(`${iso}T00:00:00Z`)
  date.setUTCDate(date.getUTCDate() + days)
  return date.toISOString().slice(0, 10)
}

export function isIsoDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false
  const date = new Date(`${value}T00:00:00Z`)
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value
}

export function formatDate(iso: string, options: Intl.DateTimeFormatOptions): string {
  return new Intl.DateTimeFormat(undefined, { ...options, timeZone: 'UTC' }).format(new Date(`${iso}T00:00:00Z`))
}

/** Days written in a row up to today. Yesterday still counts, so a streak is not lost before today is over. */
export function currentStreak(dates: Iterable<string>, today: string): number {
  const written = new Set(dates)
  let day = written.has(today) ? today : addDays(today, -1)
  let count = 0
  while (written.has(day)) {
    count++
    day = addDays(day, -1)
  }
  return count
}

/** Cells for a month grid starting on Monday; null marks padding. */
export function monthGrid(year: number, month: number): (string | null)[] {
  const first = new Date(Date.UTC(year, month, 1))
  const days = new Date(Date.UTC(year, month + 1, 0)).getUTCDate()
  const cells: (string | null)[] = Array((first.getUTCDay() + 6) % 7).fill(null)
  const start = first.toISOString().slice(0, 10)
  for (let i = 0; i < days; i++) cells.push(addDays(start, i))
  return cells
}
