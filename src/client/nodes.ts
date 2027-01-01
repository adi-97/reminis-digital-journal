import { Extension, mergeAttributes, Node } from '@tiptap/react'
import { formatDuration, isAnimated, translationLabel } from '../shared/doc'
import { isWordArt } from './wordStickers'

/**
 * A sticker sits in the line of writing: an emoji, one of the writer's own pictures, an animated one with an emoji to stand in
 * for it in plain text, or a few words (kept in `emoji`) drawn in the style named by `art`.
 */
export const Sticker = Node.create({
  name: 'sticker',
  group: 'inline',
  inline: true,
  atom: true,
  draggable: true,
  addAttributes() {
    return {
      emoji: { default: null, parseHTML: (el) => el.getAttribute('data-sticker') || null, rendered: false },
      src: { default: null, parseHTML: (el) => el.querySelector('img')?.getAttribute('src') ?? null, rendered: false },
      art: { default: null, parseHTML: (el) => el.getAttribute('data-art'), rendered: false },
      tilt: { default: 0, parseHTML: (el) => Number(el.getAttribute('data-tilt')) || 0, rendered: false }
    }
  },
  parseHTML: () => [{ tag: 'span[data-sticker]' }],
  renderHTML({ node, HTMLAttributes }) {
    const { emoji, src, art, tilt } = node.attrs as { emoji: string | null; src: string | null; art: string | null; tilt: number }
    const words = isWordArt(art)
    return [
      'span',
      mergeAttributes(HTMLAttributes, {
        class: words ? `sticker words word-${art}` : isAnimated(src) ? 'sticker animated' : 'sticker',
        'data-sticker': emoji ?? '',
        'data-tilt': tilt,
        ...(words && { 'data-art': art }),
        style: `--tilt: ${Number(tilt) || 0}deg`
      }),
      src ? ['img', { src, alt: emoji ?? 'Sticker', draggable: 'false' }] : ['span', {}, emoji ?? '']
    ]
  }
})

/** The same bin as IconTrash, which React draws and a node cannot use. */
const BIN = {
  viewBox: '0 0 24 24',
  width: '17',
  height: '17',
  fill: 'none',
  stroke: 'currentColor',
  'stroke-width': '1.8',
  'stroke-linecap': 'round',
  'stroke-linejoin': 'round',
  'aria-hidden': 'true'
}

const binButton = (label: string) => [
  'button',
  { type: 'button', class: 'icon-btn voice-delete', title: label, 'aria-label': label },
  ['http://www.w3.org/2000/svg svg', BIN, ['path', { d: 'M3 6h18M8 6V4h8v2M6 6l1 14a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2l1-14' }]]
]

export const VoiceNote = Node.create({
  name: 'voice',
  group: 'block',
  atom: true,
  addAttributes() {
    return {
      src: { default: null, parseHTML: (el) => el.getAttribute('data-voice'), rendered: false },
      seconds: { default: 0, parseHTML: (el) => Number(el.getAttribute('data-seconds')) || 0, rendered: false }
    }
  },
  parseHTML: () => [{ tag: 'div[data-voice]' }],
  renderHTML({ node, HTMLAttributes }) {
    const { src, seconds } = node.attrs as { src: string; seconds: number }
    return [
      'div',
      mergeAttributes(HTMLAttributes, { class: 'voice-note', 'data-voice': src, 'data-seconds': seconds }),
      ['span', { class: 'voice-label' }, `🎙️ Voice note · ${formatDuration(seconds)}`],
      ['audio', { src, controls: 'true', preload: 'metadata' }],
      // Editor.tsx listens for clicks on these three.
      ['button', { type: 'button', class: 'btn-soft voice-write' }, 'Write it out'],
      ['button', { type: 'button', class: 'btn-soft voice-translate' }, 'Translate'],
      binButton('Delete voice note')
    ]
  }
})

/** Marks the paragraphs a voice note was written out into, so they can be told from the writing around them. */
export const Said = Extension.create({
  name: 'said',
  addGlobalAttributes: () => [
    {
      types: ['paragraph'],
      attributes: {
        said: {
          default: null,
          parseHTML: (el) => el.getAttribute('data-said'),
          renderHTML: ({ said }) => (said ? { 'data-said': said } : {})
        }
      }
    }
  ]
})

/** What a voice note says in the other language. `of` is the recording's address. */
export const Translation = Node.create({
  name: 'translation',
  group: 'block',
  content: 'paragraph+',
  defining: true,
  addAttributes() {
    return {
      of: { default: null, parseHTML: (el) => el.getAttribute('data-translation'), rendered: false },
      language: { default: null, parseHTML: (el) => el.getAttribute('data-language'), rendered: false }
    }
  },
  parseHTML: () => [{ tag: 'div[data-translation]', contentElement: '.translation-words' }],
  renderHTML({ node, HTMLAttributes }) {
    const { of, language } = node.attrs as { of: string; language: string }
    return [
      'div',
      mergeAttributes(HTMLAttributes, { class: 'translation', 'data-translation': of, 'data-language': language }),
      ['div', { class: 'translation-head', contenteditable: 'false' }, ['span', {}, translationLabel(language)], binButton('Delete translation')],
      ['div', { class: 'translation-words', lang: language }, 0]
    ]
  }
})
