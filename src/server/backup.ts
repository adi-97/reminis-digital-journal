import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { join } from 'node:path'
import { strFromU8, strToU8, unzipSync, zipSync } from 'fflate'
import { docToMarkdown } from '../shared/doc'
import { KINDS } from '../shared/goals'
import { MAIN_JOURNAL } from '../shared/types'
import type { Archive, Store } from './store'

export const PHOTO_URL = '/api/photos/'
export const PHOTO_NAME = /^[0-9a-f]{64}\.(jpg|png|webp)$/
const MAX_PHOTO_BYTES = 10 * 1024 * 1024
export const RECORDING_NAME = /^[0-9a-f]{64}\.(webm|m4a|ogg)$/
export const MAX_RECORDING_BYTES = 100 * 1024 * 1024

const ascii = (bytes: Uint8Array, from: number, to: number): string => String.fromCharCode(...bytes.subarray(from, to))

function recordingType(bytes: Uint8Array): 'webm' | 'm4a' | 'ogg' | null {
  if (bytes[0] === 0x1a && bytes[1] === 0x45 && bytes[2] === 0xdf && bytes[3] === 0xa3) return 'webm'
  if (ascii(bytes, 4, 8) === 'ftyp') return 'm4a'
  if (ascii(bytes, 0, 4) === 'OggS') return 'ogg'
  return null
}

/** Identifies a picture from its contents, so a renamed file cannot pass as one. */
function photoType(bytes: Uint8Array): 'jpg' | 'png' | 'webp' | null {
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return 'jpg'
  if (bytes[0] === 0x89 && ascii(bytes, 1, 4) === 'PNG') return 'png'
  if (ascii(bytes, 0, 4) === 'RIFF' && ascii(bytes, 8, 12) === 'WEBP') return 'webp'
  return null
}

/** Files are named by their contents and never changed, so old versions keep showing the right one. */
function keep(folder: string, bytes: Uint8Array, type: string): string {
  const name = `${createHash('sha256').update(bytes).digest('hex')}.${type}`
  mkdirSync(folder, { recursive: true })
  if (!existsSync(join(folder, name))) writeFileSync(join(folder, name), bytes)
  return name
}

export function saveRecording(folder: string, bytes: Uint8Array): string {
  const type = recordingType(bytes)
  if (!type) throw new Error('That is not a recording this journal can play.')
  if (bytes.length > MAX_RECORDING_BYTES) throw new Error('Voice notes can be up to 100 MB.')
  return `/api/recordings/${keep(folder, bytes, type)}`
}

export function savePhoto(folder: string, bytes: Uint8Array): string {
  const type = photoType(bytes)
  if (!type) throw new Error('Only JPEG, PNG and WebP photos can be added.')
  if (bytes.length > MAX_PHOTO_BYTES) throw new Error('Photos can be up to 10 MB.')
  return `${PHOTO_URL}${keep(folder, bytes, type)}`
}

/** Where a file sits in a backup, seen from the folder of pages. */
const filePath = (src: string): string => {
  const name = src.split('/').pop() ?? ''
  return `../${RECORDING_NAME.test(name) ? 'recordings' : 'photos'}/${name}`
}

export function createBackup(store: Store, media: string): Uint8Array {
  const archive = store.toArchive()
  const files: Record<string, Uint8Array> = { 'journal.json': strToU8(JSON.stringify(archive, null, 2)) }
  const names = new Map(archive.journals?.filter((j) => j.id !== MAIN_JOURNAL).map((j) => [j.id, j.name || KINDS[j.kind].name]))
  for (const entry of archive.entries) {
    const journal = names.get(entry.journal ?? MAIN_JOURNAL)
    const facts = [entry.date, journal && `Journal: ${journal}`, entry.mood && `Mood: ${entry.mood}`, entry.tags.map((t) => `#${t}`).join(' ')].filter(Boolean)
    const markdown = `# ${entry.title || 'Untitled'}\n\n${facts.join(' | ')}\n\n${docToMarkdown(entry.content, filePath)}\n`
    files[`entries/${entry.date}-${entry.id.slice(0, 8)}.md`] = strToU8(markdown)
  }
  if (existsSync(media)) {
    for (const name of readdirSync(media)) {
      if (PHOTO_NAME.test(name)) files[`photos/${name}`] = readFileSync(join(media, name))
      if (RECORDING_NAME.test(name)) files[`recordings/${name}`] = readFileSync(join(media, name))
    }
  }
  return zipSync(files, { level: 6 })
}

export function restoreBackup(store: Store, media: string, zip: Uint8Array): { added: number; skipped: number } {
  const files = unzipSync(zip)
  if (!files['journal.json']) throw new Error('This is not a Reminis backup.')
  const result = store.importArchive(JSON.parse(strFromU8(files['journal.json'])) as Archive)
  for (const [path, bytes] of Object.entries(files)) {
    if (path.startsWith('photos/') && PHOTO_NAME.test(path.slice(7))) savePhoto(media, bytes)
    if (path.startsWith('recordings/') && RECORDING_NAME.test(path.slice(11))) saveRecording(media, bytes)
  }
  return result
}
