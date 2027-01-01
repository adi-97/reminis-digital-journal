/** How a text sticker is drawn: `.word-<art>` in styles.css. Saved pages name these, so never rename or remove one. */
export const WORD_ARTS = {
  bubble: 'Speech bubble',
  tape: 'Paper tape',
  stamp: 'Rubber stamp',
  neon: 'Neon sign',
  badge: 'Badge',
  marker: 'Highlighter',
  pop: 'Comic pop',
  ticket: 'Ticket'
} as const
export type WordArt = keyof typeof WORD_ARTS

export const isWordArt = (value: unknown): value is WordArt => typeof value === 'string' && Object.hasOwn(WORD_ARTS, value)

/** Fits across a phone's page. */
export const LONGEST_WORDS = 20

export const WORD_STICKERS: [words: string, art: WordArt][] = [
  ['Good vibes', 'neon'],
  ['Yay!', 'pop'],
  ['To do', 'tape'],
  ['Done!', 'stamp'],
  ['Today', 'badge'],
  ['Important', 'marker'],
  ['Hello!', 'bubble'],
  ['Best day ever', 'ticket'],
  ['Wow!', 'pop'],
  ['Note to self', 'tape'],
  ['Approved', 'stamp'],
  ['Self care', 'badge'],
  ['Remember this', 'marker'],
  ['Need coffee', 'bubble'],
  ['Weekend', 'neon'],
  ['Thank you', 'ticket'],
  ['Oops!', 'pop'],
  ['So tired', 'bubble'],
  ['நன்றி', 'badge'],
  ['வணக்கம்', 'bubble'],
  ['சூப்பர்!', 'pop'],
  ['மகிழ்ச்சி', 'tape'],
  ['இன்று', 'stamp'],
  ['அன்பு', 'neon']
]
