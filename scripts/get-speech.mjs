// Downloads the files for turning voice notes into text (about 80 MB) into `speech/`, skipping any already there.
// They come from one fixed version of TinyASR (Apache 2.0) and are checked before they are kept.
import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const source = 'https://raw.githubusercontent.com/dkaraush/tinyasr/caecfc07cc1ebc5cc13337642ae7641c56455a6d/'
const files = {
  'web/tinyasr.wasm': 'feaf674f85b66ff80243397f3c10f103d5eef92ffae277490601ea45af2eb0e7',
  'models/silero_vad.onnx.gz': '4f4fd094f7d05a852d037c5c190c91fd2c0b87047f4f788da63ad7322e7fbc13',
  'models/tinylid.bin.gz': '3c5a84e8ef21c8245f07a9fe1f3ea2c0bf1366b2a2db7ecc26668d491ecf8e79',
  'models/ta-te-kn-ml.tzf.gz': '650a602c38c3472f0edc7aed79419fa059dc1b8887dc2e49e2333503add04853',
  'models/en-ru-uk.tzf.gz': '5215d4e6c90b9c119f1267862d83833ba5b6ea9c28c5df4ebefe4265e26f2f53'
}
const folder = join(dirname(fileURLToPath(import.meta.url)), '..', 'speech')
const matches = (bytes, sum) => createHash('sha256').update(bytes).digest('hex') === sum

mkdirSync(folder, { recursive: true })
for (const [path, sum] of Object.entries(files)) {
  const name = path.split('/')[1]
  const target = join(folder, name)
  if (existsSync(target) && matches(readFileSync(target), sum)) {
    console.log(`${name}: already here`)
    continue
  }
  const response = await fetch(source + path)
  if (!response.ok) throw new Error(`${name}: the download failed (${response.status})`)
  const bytes = new Uint8Array(await response.arrayBuffer())
  if (!matches(bytes, sum)) throw new Error(`${name}: the file is not the expected one, so it was not kept`)
  writeFileSync(`${target}.part`, bytes)
  renameSync(`${target}.part`, target)
  console.log(`${name}: ${(bytes.length / 1e6).toFixed(1)} MB`)
}
