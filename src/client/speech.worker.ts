import type { SpeechFile, SpeechLanguage, SpokenWord } from '../shared/speech'

/** Runs the TinyASR speech engine away from the page, so writing stays smooth while it listens. */

export interface SpeechJob { pack: SpeechFile; language: SpeechLanguage; audio: Float32Array<ArrayBuffer> }
export type SpeechReply =
  | { type: 'progress'; done: number }
  | { type: 'words'; words: SpokenWord[] }
  | { type: 'error'; message: string }

// The parts of TinyASR's C interface used here (include/tinyasr.h in that project). Pointers are numbers.
interface Engine {
  memory: WebAssembly.Memory
  tinyasr_alloc(size: number): number
  tinyasr_dealloc(at: number, size: number): void
  tinyasr_load(pack: number, packSize: number, vad: number, vadSize: number, error: number, errorSize: number): number
  tinyasr_file_new(models: number, language: number, beam: number, error: number, errorSize: number): number
  tinyasr_file_push(file: number, audio: number, samples: number): void
  tinyasr_file_next(file: number): number
  tinyasr_file_finish(file: number): void
  tinyasr_file_free(file: number): void
}

const ERROR_SIZE = 512
const SAMPLE_RATE = 16_000
const STEP = SAMPLE_RATE * 5
const scope = self as unknown as { onmessage: (event: MessageEvent<SpeechJob>) => void; postMessage: (reply: SpeechReply) => void }

async function speechFile(name: SpeechFile): Promise<ArrayBuffer> {
  const response = await fetch(`/api/speech/${name}`)
  if (!response.ok) {
    const detail = (await response.json().catch(() => null)) as { error?: string } | null
    throw new Error(detail?.error ?? 'The speech files could not be read.')
  }
  if (!name.endsWith('.gz')) return response.arrayBuffer()
  return new Response(response.body!.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()
}

// Memory can move when the engine grows, so views of it are never kept.
const bytesOf = (engine: Engine) => new Uint8Array(engine.memory.buffer)

function text(engine: Engine, at: number): string {
  const bytes = bytesOf(engine)
  return new TextDecoder().decode(bytes.slice(at, bytes.indexOf(0, at)))
}

function lend<T>(engine: Engine, bytes: Uint8Array, use: (at: number) => T): T {
  const at = engine.tinyasr_alloc(bytes.length)
  bytesOf(engine).set(bytes, at)
  try {
    return use(at)
  } finally {
    engine.tinyasr_dealloc(at, bytes.length)
  }
}

/** Calls something that answers 0 and writes a reason when it fails. */
const orExplain = (engine: Engine, make: (error: number) => number): number =>
  lend(engine, new Uint8Array(ERROR_SIZE), (error) => {
    const made = make(error)
    if (!made) throw new Error(`The speech engine could not start: ${text(engine, error) || 'unknown reason'}`)
    return made
  })

async function load(pack: SpeechFile): Promise<{ engine: Engine; models: number }> {
  const [code, vadFile, packFile] = await Promise.all([speechFile('tinyasr.wasm'), speechFile('silero_vad.onnx.gz'), speechFile(pack)])
  const { instance } = await WebAssembly.instantiate(code, { env: { now: () => performance.now() / 1000 } })
  const engine = instance.exports as unknown as Engine
  const vad = new Uint8Array(vadFile)
  const words = new Uint8Array(packFile)
  const models = lend(engine, words, (w) =>
    lend(engine, vad, (v) => orExplain(engine, (error) => engine.tinyasr_load(w, words.length, v, vad.length, error, ERROR_SIZE)))
  )
  return { engine, models }
}

// The page starts a new worker for another pack, so one is enough.
let loaded: ReturnType<typeof load> | undefined

async function listen({ pack, language, audio }: SpeechJob): Promise<SpokenWord[]> {
  const { engine, models } = await (loaded ??= load(pack))
  const file = lend(engine, new TextEncoder().encode(`${language}\0`), (code) =>
    orExplain(engine, (error) => engine.tinyasr_file_new(models, code, 0, error, ERROR_SIZE))
  )
  const words: SpokenWord[] = []
  const collect = () => {
    for (let at = engine.tinyasr_file_next(file); at; at = engine.tinyasr_file_next(file)) {
      words.push(...(JSON.parse(text(engine, at)) as SpokenWord[]))
    }
  }
  try {
    for (let from = 0; from < audio.length; from += STEP) {
      const part = audio.subarray(from, from + STEP)
      const bytes = new Uint8Array(part.buffer, part.byteOffset, part.byteLength)
      lend(engine, bytes, (at) => engine.tinyasr_file_push(file, at, part.length))
      collect()
      scope.postMessage({ type: 'progress', done: Math.min(1, (from + STEP) / audio.length) })
    }
    engine.tinyasr_file_finish(file)
    collect()
  } finally {
    engine.tinyasr_file_free(file)
  }
  return words
}

scope.onmessage = async (event) => {
  try {
    scope.postMessage({ type: 'words', words: await listen(event.data) })
  } catch (error) {
    loaded = undefined
    scope.postMessage({ type: 'error', message: String((error as Error)?.message ?? error) })
  }
}
