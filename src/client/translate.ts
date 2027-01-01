import { SPEECH_LANGUAGES, type SpeechLanguage } from '../shared/speech'

/** Chrome's own translator, which TypeScript does not describe yet. It works on this computer, not online. */
interface Translator {
  translate(text: string, options?: { signal?: AbortSignal }): Promise<string>
  destroy(): void
}
interface Pair { sourceLanguage: string; targetLanguage: string }
interface TranslatorMaker {
  availability(pair: Pair): Promise<'unavailable' | 'downloadable' | 'downloading' | 'available'>
  create(options: Pair & { signal?: AbortSignal; monitor?: (monitor: EventTarget) => void }): Promise<Translator>
}

const maker = (): TranslatorMaker | undefined => (globalThis as { Translator?: TranslatorMaker }).Translator

/** Translates each paragraph. `onFetching` hears how much of Chrome's one-time language download is done, from 0 to 1. */
export async function translate(
  paragraphs: string[],
  from: SpeechLanguage,
  to: SpeechLanguage,
  onFetching: (done: number) => void,
  signal: AbortSignal
): Promise<string[]> {
  const chrome = maker()
  if (!chrome) throw new Error('Translating needs a recent Chrome on a computer. This browser does not have it.')
  const pair = { sourceLanguage: from, targetLanguage: to }
  const state = await chrome.availability(pair)
  signal.throwIfAborted()
  if (state === 'unavailable') {
    throw new Error(`Chrome cannot translate ${SPEECH_LANGUAGES[from].name} to ${SPEECH_LANGUAGES[to].name} on this computer.`)
  }
  const fetching = state !== 'available'
  // Chrome only starts a download just after a click, and writing out a long voice note takes longer than that.
  if (fetching && !navigator.userActivation.isActive) {
    throw new Error('Chrome needs to download these languages once. Press Translate again to start.')
  }
  const translator = await chrome
    .create({
      ...pair,
      signal,
      monitor: (monitor) => {
        if (fetching) monitor.addEventListener('downloadprogress', (event) => onFetching((event as ProgressEvent).loaded))
      }
    })
    .catch((err: unknown) => {
      signal.throwIfAborted()
      console.error(err)
      throw new Error('Chrome could not get these languages ready. Check your internet connection and try again.')
    })
  try {
    const translated: string[] = []
    for (const text of paragraphs) translated.push(await translator.translate(text, { signal }))
    return translated
  } catch (err) {
    signal.throwIfAborted()
    console.error(err)
    throw new Error('Chrome could not translate that voice note.')
  } finally {
    translator.destroy()
  }
}
