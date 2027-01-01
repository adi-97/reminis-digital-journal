import { INDIAN_LANGUAGES, soundsEnglish, SPEECH_LANGUAGES, type IndianLanguage, type SpeechFile, type SpeechLanguage, type SpokenChoice, type SpokenWord } from '../shared/speech'
import type { SpeechJob, SpeechReply } from './speech.worker'

const LANGUAGE_KEY = 'journal-spoken-in'
const TARGET_KEY = 'journal-translate-to'

export const savedLanguage = (): SpokenChoice => {
  const saved = localStorage.getItem(LANGUAGE_KEY)
  return saved && Object.hasOwn(SPEECH_LANGUAGES, saved) ? (saved as SpeechLanguage) : 'auto'
}
export const saveLanguage = (language: SpokenChoice): void => localStorage.setItem(LANGUAGE_KEY, language)

/** What English is translated to. Everything else is translated to English. */
export const savedTarget = (): IndianLanguage => INDIAN_LANGUAGES.find((language) => language === localStorage.getItem(TARGET_KEY)) ?? 'ta'
export const saveTarget = (language: IndianLanguage): void => localStorage.setItem(TARGET_KEY, language)

// Kept between recordings, because loading a language takes a moment and about 120 MB of memory.
let helper: { worker: Worker; pack: SpeechFile } | undefined

function helperFor(pack: SpeechFile): Worker {
  if (helper?.pack !== pack) {
    helper?.worker.terminate()
    helper = { pack, worker: new Worker(new URL('./speech.worker.ts', import.meta.url), { type: 'module' }) }
  }
  return helper.worker
}

/** The engine needs one channel at 16,000 samples a second. */
async function readAudio(src: string, signal: AbortSignal): Promise<Float32Array<ArrayBuffer>> {
  const response = await fetch(src, { signal })
  if (!response.ok) throw new Error('That voice note could not be found.')
  const sound = await new OfflineAudioContext(1, 1, 16_000).decodeAudioData(await response.arrayBuffer()).catch(() => {
    throw new Error('This browser could not read that voice note.')
  })
  const mono = new Float32Array(sound.length)
  for (let channel = 0; channel < sound.numberOfChannels; channel++) {
    const samples = sound.getChannelData(channel)
    for (let i = 0; i < mono.length; i++) mono[i] += samples[i] / sound.numberOfChannels
  }
  return mono
}

interface Heard { words: SpokenWord[]; language: SpeechLanguage }

/** With `auto`, the engine picks the likeliest of the Indian languages. */
function listen(
  audio: Float32Array<ArrayBuffer>,
  language: SpokenChoice,
  onProgress: (done: number) => void,
  signal: AbortSignal
): Promise<Heard> {
  signal.throwIfAborted()
  const { pack } = SPEECH_LANGUAGES[language === 'auto' ? 'ta' : language]
  const worker = helperFor(pack)
  return new Promise((resolve, reject) => {
    const stop = () => {
      // The engine cannot be interrupted, so stopping means ending its worker.
      worker.terminate()
      if (helper?.worker === worker) helper = undefined
      reject(signal.reason)
    }
    signal.addEventListener('abort', stop, { once: true })
    const settle = (finish: () => void) => {
      signal.removeEventListener('abort', stop)
      finish()
    }
    worker.onmessage = ({ data }: MessageEvent<SpeechReply>) => {
      if (data.type === 'progress') onProgress(data.done)
      else if (data.type === 'words') settle(() => resolve({ words: data.words, language: data.language }))
      else settle(() => reject(new Error(data.message)))
    }
    worker.onerror = () => {
      helper = undefined
      settle(() => reject(new Error('The speech engine stopped unexpectedly.')))
    }
    worker.postMessage({ pack, language, audio } satisfies SpeechJob, [audio.buffer])
  })
}

/** Turns a voice note into words on this computer. Nothing is sent anywhere else. */
export async function transcribe(
  src: string,
  choice: SpokenChoice,
  onProgress: (done: number) => void,
  signal: AbortSignal
): Promise<Heard> {
  const audio = await readAudio(src, signal)
  if (choice !== 'auto') return listen(audio, choice, onProgress, signal)
  // The audio is handed over to the engine, so the first pass gets a copy.
  const indian = await listen(audio.slice(), 'auto', (done) => onProgress(done / 2), signal)
  if (!soundsEnglish(indian.words)) return indian
  const english = await listen(audio, 'en', (done) => onProgress(0.5 + done / 2), signal)
  return english.words.length ? english : indian
}
