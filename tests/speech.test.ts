import { expect, it } from 'vitest'
import { soundsEnglish, wordsToParagraphs } from '../src/shared/speech'

const word = (text: string, start: number, join?: boolean) => ({ text, start, end: start + 0.4, join })
const texts = (words: Parameters<typeof wordsToParagraphs>[0]) => wordsToParagraphs(words).map((p) => p.content![0].text)

it('joins spoken words into paragraphs, with a new one after a long pause', () => {
  expect(texts([word('It', 0), word('rained', 0.5), word('.', 0.9, true), word('Then', 4), word('sun', 4.5)])).toEqual(['It rained.', 'Then sun'])
  expect(texts([word('மழை', 0), word('பெய்தது.', 0.5)])).toEqual(['மழை பெய்தது.'])
  expect(wordsToParagraphs([])).toEqual([])
})

it('tells English from Tamil, and keeps the two mixed as Tamil', () => {
  const said = (text: string) => text.split(' ').map((part, i) => word(part, i))
  expect(soundsEnglish(said('It rained all morning'))).toBe(true)
  expect(soundsEnglish(said('இன்று காலை மழை பெய்தது'))).toBe(false)
  expect(soundsEnglish(said('நான் office meeting முடிச்சிட்டு வந்தேன்'))).toBe(false)
  expect(soundsEnglish([])).toBe(true)
})
