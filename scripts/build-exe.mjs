// Makes release/Reminis: Reminis.exe and everything it needs, so Node does not have to be installed.
// Nothing is downloaded. It uses this computer's own node.exe and the C# compiler that comes with Windows.
import { execFileSync } from 'node:child_process'
import { copyFileSync, cpSync, existsSync, mkdirSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { build } from 'esbuild' // Comes with tsx.

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const release = join(root, 'release', 'Reminis')
const app = join(release, 'app')
const compiler = join(process.env.WINDIR ?? 'C:\\Windows', 'Microsoft.NET', 'Framework64', 'v4.0.30319', 'csc.exe')
if (process.platform !== 'win32' || !existsSync(compiler)) throw new Error('This needs Windows with .NET Framework 4.')

// Only the program is replaced. A `data` folder beside it may hold someone's journal.
try {
  rmSync(app, { recursive: true, force: true })
  rmSync(join(release, 'Reminis.exe'), { force: true })
} catch {
  throw new Error('Reminis is still running. Right-click its icon by the clock, choose Quit, and try again.')
}
mkdirSync(app, { recursive: true })

await build({
  stdin: {
    contents: `import './src/server/index.ts'
      process.stdin.resume()
      process.stdin.on('end', () => process.emit('SIGTERM'))`,
    resolveDir: root
  },
  outfile: join(app, 'server.mjs'),
  bundle: true,
  platform: 'node',
  format: 'esm',
  target: 'node22'
})
cpSync(join(root, 'dist'), join(app, 'dist'), { recursive: true })
if (existsSync(join(root, 'speech'))) cpSync(join(root, 'speech'), join(app, 'speech'), { recursive: true })
copyFileSync(process.execPath, join(app, 'node.exe'))

const source = join(root, 'scripts', 'windows')
execFileSync(
  compiler,
  ['/nologo', '/target:winexe', '/optimize', `/win32icon:${join(source, 'reminis.ico')}`, `/out:${join(release, 'Reminis.exe')}`,
    '/r:System.Windows.Forms.dll', '/r:System.Drawing.dll', join(source, 'Reminis.cs')],
  { stdio: 'inherit' }
)

// On this computer the exe carries on with the journal that is already here.
const note = join(release, 'data-folder.txt')
if (existsSync(join(root, 'data', 'journal.db')) && !existsSync(note)) writeFileSync(note, join(root, 'data'))
console.log(`Ready: ${join(release, 'Reminis.exe')}`)
