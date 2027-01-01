import { expect, it } from 'vitest'
import { languageOf } from '../src/shared/speech'
import { countWords, docToMarkdown, docToText, DRAWING } from '../src/shared/doc'

const doc = {
  type: 'doc',
  content: [
    { type: 'paragraph', content: [{ type: 'text', text: 'Good day' }, { type: 'sticker', attrs: { emoji: '🌸', src: null } }, { type: 'text', text: 'out' }] },
    { type: 'voice', attrs: { src: '/api/recordings/a.webm', seconds: 65 } },
    { type: 'image', attrs: { src: '/api/photos/b.png', alt: DRAWING } }
  ]
}

it('describes stickers, voice notes and drawings in plain text', () => {
  expect(docToText(doc)).toBe('Good day🌸out\n[voice note 1:05]\n[drawing]')
})

it('links to their files in a Markdown backup', () => {
  const markdown = docToMarkdown(doc, (src) => `../files/${src.split('/').pop()}`)
  expect(markdown).toBe('Good day🌸out\n\n[voice note 1:05](../files/a.webm)\n\n![drawing](../files/b.png)')
})

it('counts only written words', () => {
  expect(countWords(doc)).toBe(3)
})

it('a text sticker keeps its words apart from the writing', () => {
  const words = { type: 'sticker', attrs: { emoji: 'Best day ever', art: 'ticket', src: null } }
  const page = { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'out' }, words, { type: 'text', text: 'late' }] }] }
  expect(docToText(page)).toBe('out[Best day ever]late')
  expect(docToMarkdown(page, (src) => src)).toBe('out[Best day ever]late')
  expect(countWords(page)).toBe(2)
})

it('an animated sticker is exported as its emoji, because its picture belongs to the app', () => {
  const page = { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'sticker', attrs: { emoji: '💖', src: '/stickers/heart.svg', tilt: 3 } }] }] }
  expect(docToMarkdown(page, (src) => src)).toContain('💖')
  expect(docToMarkdown(page, (src) => src)).not.toContain('/stickers/')
  expect(docToText(page)).toBe('💖')
})

it('a translation can be searched and exported, and does not count as words written', () => {
  const words = (text: string) => ({ type: 'paragraph', content: [{ type: 'text', text }] })
  const page = { type: 'doc', content: [words('நல்ல நாள்'), { type: 'translation', attrs: { of: '/a.webm', language: 'en' }, content: [words('Good day'), words('Bye')] }] }
  expect(docToText(page)).toContain('Good day\nBye')
  expect(countWords(page)).toBe(2)
  expect(docToMarkdown(page, (src) => src)).toBe('நல்ல நாள்\n\n> *Translation · English*\n>\n> Good day\n> \n> Bye')
  expect(languageOf('இன்று office போனேன்')).toBe('ta')
  expect(languageOf('Went to the office today')).toBe('en')
  expect(languageOf('ఈరోజు office వెళ్ళాను')).toBe('te')
  expect(languageOf('ಇಂದು office ಹೋದೆ')).toBe('kn')
  expect(languageOf('ഇന്ന് office പോയി')).toBe('ml')
})
