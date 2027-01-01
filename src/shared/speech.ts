import type { DocNode } from './types'

export type SpeechLanguage = 'ta' | 'en'

/** The speech files the server may hand out. They are fetched once with `npm run speech`. */
export const SPEECH_FILES = ['tinyasr.wasm', 'silero_vad.onnx.gz', 'ta-te-kn-ml.tzf.gz', 'en-ru-uk.tzf.gz'] as const
export type SpeechFile = (typeof SPEECH_FILES)[number]

export const SPEECH_LANGUAGES: Record<SpeechLanguage, { name: string; pack: SpeechFile }> = {
  ta: { name: 'தமிழ் (Tamil)', pack: 'ta-te-kn-ml.tzf.gz' },
  en: { name: 'English', pack: 'en-ru-uk.tzf.gz' }
}

/** `auto` works out the language from what was said. */
export type SpokenChoice = SpeechLanguage | 'auto'

export const otherLanguage = (language: SpeechLanguage): SpeechLanguage => (language === 'ta' ? 'en' : 'ta')

/** Times are in seconds. `join` means no space before the word. */
export interface SpokenWord { text: string; start: number; end: number; join?: boolean }

/**
 * For words from the Tamil engine, which also follows English and the two mixed, and writes each in its own letters.
 * The English engine spells English better, but hears nothing at all in Tamil.
 */
export const soundsEnglish = (words: { text: string }[]): boolean =>
  words.filter((word) => /[\u0B80-\u0BFF]/.test(word.text)).length <= words.length * 0.1

/** The language of words that were written out, and perhaps corrected since. */
export const languageOf = (text: string): SpeechLanguage =>
  soundsEnglish(text.split(/\s+/).map((word) => ({ text: word }))) ? 'en' : 'ta'

const PARAGRAPH_PAUSE = 2

/** Starts a new paragraph after a long pause. */
export function wordsToParagraphs(words: SpokenWord[]): DocNode[] {
  const paragraphs: string[] = []
  let last: SpokenWord | undefined
  for (const word of words) {
    if (!last || word.start - last.end >= PARAGRAPH_PAUSE) paragraphs.push(word.text)
    else paragraphs[paragraphs.length - 1] += (word.join ? '' : ' ') + word.text
    last = word
  }
  return paragraphs
    .map((text) => text.trim())
    .filter(Boolean)
    .map((text) => ({ type: 'paragraph', content: [{ type: 'text', text }] }))
}
