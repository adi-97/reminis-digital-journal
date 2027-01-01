import type { DocNode } from './types'

export type IndianLanguage = 'ta' | 'te' | 'kn' | 'ml'
export type SpeechLanguage = IndianLanguage | 'en'

/** The speech files the server may hand out. They are fetched once with `npm run speech`. */
export const SPEECH_FILES = ['tinyasr.wasm', 'silero_vad.onnx.gz', 'tinylid.bin.gz', 'ta-te-kn-ml.tzf.gz', 'en-ru-uk.tzf.gz'] as const
export type SpeechFile = (typeof SPEECH_FILES)[number]

export const SPEECH_LANGUAGES: Record<SpeechLanguage, { name: string; pack: SpeechFile }> = {
  ta: { name: 'தமிழ் (Tamil)', pack: 'ta-te-kn-ml.tzf.gz' },
  te: { name: 'తెలుగు (Telugu)', pack: 'ta-te-kn-ml.tzf.gz' },
  kn: { name: 'ಕನ್ನಡ (Kannada)', pack: 'ta-te-kn-ml.tzf.gz' },
  ml: { name: 'മലയാളം (Malayalam)', pack: 'ta-te-kn-ml.tzf.gz' },
  en: { name: 'English', pack: 'en-ru-uk.tzf.gz' }
}

/** `auto` works out the language from what was said. */
export type SpokenChoice = SpeechLanguage | 'auto'

/** The letters each language is written in. */
const LETTERS: Record<IndianLanguage, RegExp> = {
  ta: /[\u0B80-\u0BFF]/g,
  te: /[\u0C00-\u0C7F]/g,
  kn: /[\u0C80-\u0CFF]/g,
  ml: /[\u0D00-\u0D7F]/g
}
export const INDIAN_LANGUAGES = Object.keys(LETTERS) as IndianLanguage[]

/** Times are in seconds. `join` means no space before the word. */
export interface SpokenWord { text: string; start: number; end: number; join?: boolean }

/**
 * For words from the Indian languages' engine, which also follows English mixed in, and writes each in its own letters.
 * The English engine spells English better, but hears nothing at all in the others.
 */
export const soundsEnglish = (words: { text: string }[]): boolean =>
  words.filter((word) => /[\u0B80-\u0D7F]/.test(word.text)).length <= words.length * 0.1

/** The language of words that were written out, and perhaps corrected since. */
export function languageOf(text: string): SpeechLanguage {
  if (soundsEnglish(text.split(/\s+/).map((word) => ({ text: word })))) return 'en'
  const letters = (language: IndianLanguage) => text.match(LETTERS[language])?.length ?? 0
  return INDIAN_LANGUAGES.reduce((most, language) => (letters(language) > letters(most) ? language : most))
}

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
    // The engine often ends a sentence in these languages with a quotation mark that was never opened.
    .map((text) => (/(^|\s)'/.test(text) ? text : text.replace(/([\u0B80-\u0D7F][.?!])'/g, '$1')).trim())
    .filter(Boolean)
    .map((text) => ({ type: 'paragraph', content: [{ type: 'text', text }] }))
}
