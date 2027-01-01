import { readFileSync } from 'node:fs'
import { expect, it } from 'vitest'
import { dress, THEMES } from '../src/client/themes'

type Rgb = [number, number, number]
const rgb = (hex: string): Rgb => {
  const full = hex.length === 4 ? [...hex.slice(1)].map((c) => c + c).join('') : hex.slice(1)
  return [0, 2, 4].map((i) => parseInt(full.slice(i, i + 2), 16)) as Rgb
}
const mix = (a: string, share: number, b: string): Rgb => rgb(a).map((v, i) => v * share + rgb(b)[i] * (1 - share)) as Rgb
const light = (c: Rgb): number => {
  const [r, g, b] = c.map((v) => (v / 255 <= 0.03928 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4))
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}
const contrast = (a: Rgb, b: Rgb): number => {
  const [low, high] = [light(a), light(b)].sort((x, y) => x - y)
  return (high + 0.05) / (low + 0.05)
}

it('every theme has its own id and name', () => {
  expect(new Set(THEMES.map((t) => t.id)).size).toBe(THEMES.length)
  expect(new Set(THEMES.map((t) => t.name)).size).toBe(THEMES.length)
})

it('writing and lettering are readable in every theme', () => {
  const faint = THEMES.flatMap((t) =>
    Object.entries({
      ink: contrast(rgb(t.ink), rgb(t.paper)),
      heading: contrast(rgb(t.heading), rgb(t.paper)),
      // The faintest text in styles.css: --ink-faint.
      faint: contrast(mix(t.ink, 0.68, t.paper), rgb(t.paper)),
      cover: contrast(rgb(t.foil), rgb(t.cover)),
      button: contrast(rgb('#fffaf2'), rgb(t.cover))
    })
      .filter(([, ratio]) => ratio < 4.5)
      .map(([part, ratio]) => `${t.id} ${part} ${ratio.toFixed(2)}`)
  )
  expect(faint).toEqual([])
})

it('the marked day in a planner is readable on every weekday', () => {
  const css = readFileSync('src/client/looks.css', 'utf8')
  const days = [...css.matchAll(/data-day='(\w+)'\]\) \{ --day-accent: (#\w+)/g)]
  expect(days).toHaveLength(7)
  const faint = days.filter(([, , color]) => contrast(rgb('#fffaf2'), rgb(color)) < 4.5).map(([, day]) => day)
  expect(faint).toEqual([])
})

it('words stay readable whatever colours are chosen', () => {
  const faint: string[] = []
  for (const theme of [THEMES[0], THEMES[1]]) {
    for (const color of ['#000000', '#ffffff', '#808080', '#ff0000', '#00ff00', '#0000ff', '#ffff00', '#777777', '#c08040', '#6a8f9d']) {
      for (const other of ['#ffffff', '#808080', '#102030', '#ffee00']) {
        const t = dress(theme, { cover: color, paper: other })
        const parts = {
          ink: contrast(rgb(t.ink), rgb(t.paper)),
          faint: contrast(mix(t.ink, 0.68, t.paper), rgb(t.paper)),
          heading: contrast(rgb(t.heading), rgb(t.paper)),
          cover: contrast(rgb(t.foil), rgb(t.cover)),
          button: contrast(rgb(t.onCover), rgb(t.cover))
        }
        for (const [part, ratio] of Object.entries(parts)) if (ratio < 4.5) faint.push(`${theme.id} ${color} on ${other}: ${part} ${ratio.toFixed(2)}`)
      }
    }
  }
  expect(faint).toEqual([])
})
