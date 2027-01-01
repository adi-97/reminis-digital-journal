import { existsSync } from 'node:fs'
import { expect, test, type Locator, type Page } from '@playwright/test'
import { SPEECH_FILES } from '../src/shared/speech'

test.use({
  permissions: ['microphone'],
  launchOptions: { args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'] }
})

const title = 'Title this page…'

async function freshPage(page: Page, name: string): Promise<void> {
  await page.goto('/')
  await page.getByRole('button', { name: 'Open Reminis' }).click()
  const before = page.locator('.page-right [data-old]')
  await page.getByPlaceholder(title).evaluate((el) => el.setAttribute('data-old', ''))
  await page.getByRole('button', { name: 'New page' }).click()
  await expect(before).toHaveCount(0)
  await page.getByPlaceholder(title).fill(name)
}

async function reopen(page: Page, name: string): Promise<void> {
  await expect(page.locator('.right-topbar .save-status')).toHaveText('Saved')
  await page.reload()
  await page.getByRole('button', { name: 'Open Reminis' }).click()
  await expect(page.getByPlaceholder(title)).toHaveValue(name)
}

async function png(page: Page): Promise<Buffer> {
  const bytes = await page.evaluate(async () => {
    const canvas = new OffscreenCanvas(40, 30)
    canvas.getContext('2d')!.fillRect(0, 0, 40, 30)
    return [...new Uint8Array(await (await canvas.convertToBlob({ type: 'image/png' })).arrayBuffer())]
  })
  return Buffer.from(bytes)
}

// The name on the cover is kept on the server, which these tests share.
test.afterEach(async ({ request }) => {
  await request.put('/api/journals/main', { data: { name: '', emblem: '' } })
})

test('the diary opens with an animation, which can be skipped and respects reduced motion', async ({ page }) => {
  const cover = page.getByRole('button', { name: 'Open Reminis' })
  const show = page.locator('.opening')
  await page.goto('/')
  await cover.dblclick()
  await expect(show).toHaveCount(1)
  await expect(page.locator('.opening-piece')).toHaveCount(22)
  await expect(show).toHaveCount(0)
  expect(await page.locator('.app-shell').evaluate((el) => getComputedStyle(el).transform)).toBe('none')
  await expect(page.getByPlaceholder(title)).toBeVisible()

  await page.getByRole('button', { name: 'Close book' }).click()
  await cover.click()
  await page.keyboard.press('Escape')
  expect(await show.count()).toBe(0)

  await page.getByRole('button', { name: 'Close book' }).click()
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await cover.click()
  expect(await show.count()).toBe(0)
  await expect(page.getByPlaceholder(title)).toBeVisible()
})

test('stickers join the writing without replacing it, and stay', async ({ page }) => {
  await freshPage(page, 'Sticky')
  const doc = page.locator('.tiptap-doc')
  await doc.fill('Keep these words')
  await doc.press('Control+a')
  await page.getByRole('button', { name: 'Stickers' }).click()
  await page.getByRole('button', { name: 'Beating heart' }).click()
  await expect(doc).toHaveText('Keep these words')
  const animated = doc.locator('.sticker.animated img')
  await expect.poll(() => animated.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBe(120)
  const first = await animated.screenshot()
  await expect.poll(async () => (await animated.screenshot()).equals(first)).toBe(false)

  await page.getByRole('button', { name: 'Stickers' }).click()
  await page.getByLabel('Sticker picture').setInputFiles({ name: 's.png', mimeType: 'image/png', buffer: await png(page) })
  await expect(doc.locator('.sticker')).toHaveCount(2)
  await reopen(page, 'Sticky')
  await expect(doc).toContainText('Keep these words')
  await expect.poll(() => doc.locator('.sticker:not(.animated) img').evaluate((img: HTMLImageElement) => img.naturalWidth)).toBe(40)
  await page.getByRole('button', { name: 'Stickers' }).click()
  await expect(page.getByRole('button', { name: 'My sticker' })).toHaveCount(1)
})

test('text stickers can be picked or written, and stay', async ({ page }) => {
  await freshPage(page, 'Wordy')
  const doc = page.locator('.tiptap-doc')
  await doc.fill('Went out')
  const open = () => page.getByRole('button', { name: 'Stickers' }).click()
  await open()
  await page.getByRole('button', { name: 'Best day ever' }).click()
  await expect(doc.locator('.word-ticket')).toHaveText('Best day ever')
  await open()
  await page.getByLabel('Write your own').fill('Café <b>day</b> wide')
  await page.screenshot({ path: test.info().outputPath('picker.png') })
  await page.getByRole('button', { name: ': Neon sign' }).click()
  await expect(doc.locator('.word-neon')).toHaveText('Café <b>day</b> wide')
  for (const name of ['To do', 'Done!', 'Today', 'Important', 'Yay!', 'வணக்கம்', 'நன்றி']) {
    await open()
    await page.getByRole('button', { name, exact: true }).click()
  }
  await page.screenshot({ path: test.info().outputPath('page.png') })
  await reopen(page, 'Wordy')
  await expect(doc.locator('.sticker.words')).toHaveCount(9)
  await expect(doc).toContainText('Went out')
  await expect(page.locator('.opening')).toHaveCount(0)
  await page.setViewportSize({ width: 340, height: 640 })
  const spill = () => page.locator('.page-right').evaluate((el) => el.scrollWidth - el.clientWidth)
  expect(await spill()).toBeLessThanOrEqual(0)
  await page.screenshot({ path: test.info().outputPath('phone.png') })
  await open()
  expect(await spill()).toBeLessThanOrEqual(0)
})

test('emojis have their own section and join the words', async ({ page }) => {
  await freshPage(page, 'Emojis')
  const doc = page.locator('.tiptap-doc')
  await doc.fill('Lovely day')
  await page.getByRole('button', { name: 'Emojis' }).click()
  const emojis = page.getByRole('group', { name: 'Emojis' })
  await emojis.getByRole('button', { name: '🌻' }).click()
  await emojis.getByRole('button', { name: '😀' }).click()
  await expect(doc).toHaveText('Lovely day🌻😀')
  await page.getByRole('button', { name: 'Stickers' }).click()
  await expect(emojis).toHaveCount(0)
  // Every animated sticker in the picker has its file.
  const pictures = page.locator('.sticker-choice.animated img')
  await expect(pictures).toHaveCount(18)
  await expect.poll(() => pictures.evaluateAll((all) => all.every((img) => (img as HTMLImageElement).naturalWidth === 120))).toBe(true)
})

test('emojis go into the title where the cursor was', async ({ page }) => {
  await freshPage(page, 'Beach day')
  const field = page.getByPlaceholder(title)
  const open = page.getByRole('button', { name: 'Add an emoji to the title' })
  const emojis = page.getByRole('group', { name: 'Title emojis' })
  await field.press('Home')
  await open.click()
  await emojis.getByRole('button', { name: '🌻' }).click()
  await emojis.getByRole('button', { name: '😀' }).click()
  await expect(field).toHaveValue('🌻😀Beach day')
  await page.screenshot({ path: test.info().outputPath('wide.png') })
  await page.setViewportSize({ width: 340, height: 640 })
  await page.screenshot({ path: test.info().outputPath('phone.png') })
  await page.setViewportSize({ width: 1280, height: 720 })
  await page.keyboard.press('Escape')
  await expect(emojis).toHaveCount(0)

  // Opened again and not clicked, the title takes them at the end.
  await reopen(page, '🌻😀Beach day')
  await open.click()
  await emojis.getByRole('button', { name: '🌻' }).click()
  await expect(field).toHaveValue('🌻😀Beach day🌻')
})

test('a voice note is recorded, kept and played, and the page waits for it', async ({ page }) => {
  await freshPage(page, 'Spoken')
  await page.getByRole('button', { name: 'Record a voice note' }).click()
  await expect(page.getByText(/^Recording 0:0[1-9]/)).toBeVisible()
  await page.getByRole('button', { name: 'New page' }).click()
  await expect(page.getByText('Finish or discard what you are adding before leaving this page.')).toBeVisible()
  await expect(page.getByPlaceholder(title)).toHaveValue('Spoken')
  await page.getByRole('button', { name: 'Keep only the sound' }).click()
  await expect(page.locator('.voice-note')).toHaveCount(1)

  await reopen(page, 'Spoken')
  const played = await page.locator('.voice-note audio').evaluate(async (audio: HTMLAudioElement) => {
    audio.muted = true
    await audio.play()
    await new Promise((done) => setTimeout(done, 600))
    return audio.currentTime
  })
  expect(played).toBeGreaterThan(0)
})

test('a voice note has its own delete button, and undo brings it back', async ({ page }) => {
  await freshPage(page, 'Second thoughts')
  const notes = page.locator('.voice-note')
  for (const count of [1, 2]) {
    await page.getByRole('button', { name: 'Record a voice note' }).click()
    await expect(page.getByText(/^Recording 0:0[1-9]/)).toBeVisible()
    await page.getByRole('button', { name: 'Keep only the sound' }).click()
    await expect(notes).toHaveCount(count)
  }
  // Undo treats changes within half a second as one.
  await page.waitForTimeout(700)
  const [first, second] = await notes.evaluateAll((all) => all.map((el) => (el as HTMLElement).dataset.voice!))
  await notes.first().getByRole('button', { name: 'Delete voice note' }).click()
  await expect(notes).toHaveCount(1)
  await expect(notes).toHaveAttribute('data-voice', second)
  await page.locator('.tiptap-doc').press('Control+z')
  await expect(notes).toHaveCount(2)
  await expect(notes.first()).toHaveAttribute('data-voice', first)

  await page.setViewportSize({ width: 340, height: 640 })
  const bin = (await notes.first().getByRole('button', { name: 'Delete voice note' }).boundingBox())!
  const note = (await notes.first().boundingBox())!
  expect(bin.x + bin.width).toBeLessThanOrEqual(note.x + note.width)
  await page.screenshot({ path: test.info().outputPath('phone.png') })
  await page.setViewportSize({ width: 1280, height: 720 })
  await page.screenshot({ path: test.info().outputPath('wide.png') })
  await notes.first().getByRole('button', { name: 'Delete voice note' }).click()
  await notes.first().getByRole('button', { name: 'Delete voice note' }).click()
  await reopen(page, 'Second thoughts')
  await expect(notes).toHaveCount(0)
})

test('a voice note is kept when it cannot be written out', async ({ page }) => {
  await freshPage(page, 'Unheard')
  await page.route('**/api/speech/**', (route) => route.fulfill({ status: 404, json: { error: 'Run "npm run speech" once' } }))
  await page.getByRole('button', { name: 'Record a voice note' }).click()
  await expect(page.getByText(/^Recording 0:0[1-9]/)).toBeVisible()
  await page.getByLabel('Spoken in').selectOption('en')
  await page.getByRole('button', { name: 'Stop and write it out' }).click()
  await expect(page.getByRole('alert')).toContainText('npm run speech')
  await expect(page.locator('.voice-note')).toHaveCount(1)

  await page.locator('.voice-label').click()
  await expect(page.getByLabel('Spoken in')).toHaveValue('en')
  await expect(page.getByRole('button', { name: 'Write it out' })).toBeEnabled()
})

test('the real speech engine runs in the page', async ({ page }) => {
  test.skip(!SPEECH_FILES.every((file) => existsSync(`speech/${file}`)), 'needs the files from "npm run speech"')
  test.setTimeout(90_000)
  await freshPage(page, 'Beeps')
  await page.getByRole('button', { name: 'Record a voice note' }).click()
  await expect(page.getByText(/^Recording 0:0[1-9]/)).toBeVisible()
  await page.getByRole('button', { name: 'Keep only the sound' }).click()
  for (const language of ['ta', 'auto']) {
    await page.locator('.voice-label').click()
    await page.getByLabel('Spoken in').selectOption(language)
    await page.getByRole('button', { name: 'Write it out' }).click()
    // The test microphone only beeps.
    await expect(page.getByRole('alert')).toContainText(/words were heard/, { timeout: 40_000 })
  }
})

test('a voice note is translated under its words, and again after they are corrected', async ({ page }) => {
  // Stand-ins for the speech engine and for Chrome's translator, which would need a download.
  await page.addInitScript(() => {
    class Engine {
      onmessage?: (event: unknown) => void
      postMessage() {
        const words = ['இன்று', 'நல்ல', 'நாள்'].map((text, i) => ({ text, start: i, end: i + 1 }))
        words.push({ text: 'நன்றி', start: 9, end: 10 })
        setTimeout(() => this.onmessage?.({ data: { type: 'words', words, language: 'ta' } }))
      }
      terminate() {}
    }
    Object.assign(window, { Worker: Engine })
    Object.defineProperty(window, 'Translator', {
      value: {
        availability: async () => (localStorage.getItem('test-no-languages') ? 'unavailable' : 'available'),
        create: async (pair: { sourceLanguage: string; targetLanguage: string }) => ({
          translate: async (text: string) => `${pair.sourceLanguage}>${pair.targetLanguage} ${text}`,
          destroy() {}
        })
      }
    })
  })
  await freshPage(page, 'Two tongues')
  await page.getByRole('button', { name: 'Record a voice note' }).click()
  await expect(page.getByText(/^Recording 0:0[1-9]/)).toBeVisible()
  await page.getByRole('button', { name: 'Keep only the sound' }).click()
  const translate = page.locator('.voice-note').getByRole('button', { name: 'Translate' })
  const said = page.locator('.tiptap-doc > p[data-said]')
  const result = page.locator('.translation-words p')

  await translate.click()
  await expect(said).toHaveText(['இன்று நல்ல நாள்', 'நன்றி'])
  await expect(result).toHaveText(['ta>en இன்று நல்ல நாள்', 'ta>en நன்றி'])
  await expect(page.getByText('Translation · English')).toBeVisible()
  await expect(page.getByRole('alert')).toHaveCount(0)

  // Writing of one's own below is left out, and the corrected words replace the earlier translation.
  await page.locator('.tiptap-doc > p').last().click()
  await page.keyboard.type('My own line')
  await said.last().click()
  await page.keyboard.press('End')
  await page.keyboard.type('!')
  await translate.click()
  await expect(result).toHaveText(['ta>en இன்று நல்ல நாள்', 'ta>en நன்றி!'])
  await expect(page.locator('.tiptap-doc > p').last()).toHaveText('My own line')

  await reopen(page, 'Two tongues')
  await expect(result).toHaveCount(2)
  await translate.click()
  await expect(page.locator('.translation')).toHaveCount(1)
  await expect(said).toHaveCount(2)
  await page.screenshot({ path: test.info().outputPath('wide.png') })
  await page.setViewportSize({ width: 340, height: 740 })
  const note = (await page.locator('.voice-note').boundingBox())!
  for (const button of await page.locator('.voice-note button').all()) {
    const box = (await button.boundingBox())!
    expect(box.x + box.width).toBeLessThanOrEqual(note.x + note.width)
    expect(box.y + box.height).toBeLessThanOrEqual(note.y + note.height)
  }
  await page.screenshot({ path: test.info().outputPath('phone.png') })

  await page.evaluate(() => localStorage.setItem('test-no-languages', '1'))
  await translate.click()
  await expect(page.getByRole('alert')).toContainText('cannot translate')
  await expect(page.locator('.translation')).toHaveCount(1)
  await page.getByRole('button', { name: 'Delete translation' }).click()
  await expect(page.locator('.translation')).toHaveCount(0)
  await expect(said).toHaveCount(2)
})

test('a voice note is tried in another language, and English goes to the chosen one', async ({ page }) => {
  await page.addInitScript(() => {
    const heard: Record<string, string> = { auto: 'ಒಳ್ಳೆಯ ದಿನ', te: 'మంచి రోజు', en: 'Good day' }
    class Engine {
      onmessage?: (event: unknown) => void
      postMessage({ language }: { language: string }) {
        const words = heard[language] ? [{ text: heard[language], start: 0, end: 1 }] : []
        setTimeout(() => this.onmessage?.({ data: { type: 'words', words, language: language === 'auto' ? 'kn' : language } }))
      }
      terminate() {}
    }
    Object.assign(window, { Worker: Engine })
    Object.defineProperty(window, 'Translator', {
      value: {
        availability: async () => 'available',
        create: async (pair: { sourceLanguage: string; targetLanguage: string }) => ({
          translate: async (text: string) => `${pair.sourceLanguage}>${pair.targetLanguage} ${text}`,
          destroy() {}
        })
      }
    })
  })
  await freshPage(page, 'Many tongues')
  await page.getByRole('button', { name: 'Record a voice note' }).click()
  await expect(page.getByText(/^Recording 0:0[1-9]/)).toBeVisible()
  await page.getByLabel('Translate English to').selectOption('te')
  await page.screenshot({ path: test.info().outputPath('choices.png') })
  await page.getByRole('button', { name: 'Stop and write it out' }).click()
  const said = page.locator('.tiptap-doc > p[data-said]')
  const writtenIn = page.getByLabel('Written out in')
  await expect(said).toHaveText(['ಒಳ್ಳೆಯ ದಿನ'])
  await expect(writtenIn).toHaveValue('kn')
  await writtenIn.selectOption('te')
  await expect(said).toHaveText(['మంచి రోజు'])
  // Hearing nothing keeps the words that are there, and the choice to try again.
  await writtenIn.selectOption('ml')
  await expect(page.getByRole('alert')).toContainText('No മലയാളം (Malayalam) words were heard')
  await expect(said).toHaveText(['మంచి రోజు'])
  await expect(writtenIn).toHaveValue('te')
  await writtenIn.selectOption('en')
  await expect(said).toHaveText(['Good day'])
  await page.screenshot({ path: test.info().outputPath('written.png') })
  await page.getByRole('button', { name: 'Translate to తెలుగు (Telugu)' }).click()
  await expect(page.locator('.translation-words p')).toHaveText(['en>te Good day'])
  await expect(page.getByText('Translation · తెలుగు (Telugu)')).toBeVisible()
})

test('a voice note that cannot be saved is kept to try again', async ({ page }) => {
  await freshPage(page, 'Patient voice')
  await page.route('**/api/recordings', (route) => route.abort())
  await page.getByRole('button', { name: 'Record a voice note' }).click()
  await expect(page.getByText(/^Recording 0:0[1-9]/)).toBeVisible()
  await page.getByRole('button', { name: 'Keep only the sound' }).click()
  await expect(page.getByRole('button', { name: 'Try again' })).toBeVisible()
  await page.unroute('**/api/recordings')
  await page.getByRole('button', { name: 'Try again' }).click()
  await expect(page.locator('.voice-note')).toHaveCount(1)
})

test('a drawing can be undone, added, and carried on with', async ({ page }) => {
  await freshPage(page, 'Sketch')
  const line = async (y: number) => {
    const box = (await page.locator('.drawing canvas').boundingBox())!
    await page.mouse.move(box.x + 60, box.y + y)
    await page.mouse.down()
    await page.mouse.move(box.x + 260, box.y + y, { steps: 5 })
    await page.mouse.up()
  }
  const inked = (selector: string, y: number) =>
    page.locator(selector).evaluate((el, at) => {
      const canvas = new OffscreenCanvas(1200, 800)
      const ctx = canvas.getContext('2d')!
      ctx.drawImage(el as HTMLCanvasElement, 0, 0, 1200, 800)
      return ctx.getImageData(150 * 1.25, at, 1, 1).data[2] < 150
    }, y)

  await page.getByRole('button', { name: 'Draw', exact: true }).click()
  const scale = 800 / (await page.locator('.drawing canvas').boundingBox())!.height
  await line(80)
  await line(160)
  expect(await inked('.drawing canvas', Math.round(160 * scale))).toBe(true)
  await page.keyboard.press('Control+z')
  await expect.poll(() => inked('.drawing canvas', Math.round(160 * scale))).toBe(false)
  await page.keyboard.press('Control+y')
  await expect.poll(() => inked('.drawing canvas', Math.round(160 * scale))).toBe(true)
  await page.keyboard.press('Control+z')
  await page.getByRole('button', { name: 'Add to page' }).click()
  const image = page.locator('.tiptap-doc img')
  await expect(image).toHaveCount(1)
  const first = await image.getAttribute('src')

  await image.click()
  await page.getByRole('button', { name: 'Carry on with this drawing' }).click()
  await expect.poll(() => inked('.drawing canvas', Math.round(80 * scale))).toBe(true)
  await line(240)
  await page.getByRole('button', { name: 'Add to page' }).click()
  await expect(image).not.toHaveAttribute('src', first!)
  await expect(image).toHaveCount(1)
  await reopen(page, 'Sketch')
  await expect(image).toHaveCount(1)
})

test('only looking at a page does not change it', async ({ page, request }) => {
  const made = await (await request.post('/api/entries', { data: { date: '2026-12-01' } })).json()
  const quote = { type: 'blockquote', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Ends here' }] }] }
  const saved = await (
    await request.put(`/api/entries/${made.id}`, {
      data: { revision: made.revision, body: { title: 'Old page', content: { type: 'doc', content: [quote] }, mood: null, tags: [] } }
    })
  ).json()
  await page.goto('/')
  await page.getByRole('button', { name: 'Open Reminis' }).click()
  await page.getByRole('button', { name: 'Search' }).click()
  await page.locator('.entry-card', { hasText: 'Old page' }).click()
  await page.locator('.tiptap-doc').click()
  await page.waitForTimeout(2200)
  const after = await (await request.get(`/api/entries/${made.id}`)).json()
  expect(after.revision).toBe(saved.revision)
  await page.locator('.tiptap-doc').press('Control+End')
  await page.keyboard.type('More')
  await expect.poll(async () => (await (await request.get(`/api/entries/${made.id}`)).json()).revision).toBeGreaterThan(saved.revision)
})

/** Opens the themes panel, does something there, and closes it. */
async function restyle(page: Page, change: (panel: Locator) => Promise<void>): Promise<void> {
  await page.getByRole('button', { name: 'Themes', exact: true }).click()
  const panel = page.getByRole('dialog', { name: 'Themes and style' })
  await change(panel)
  await panel.getByRole('button', { name: 'Done' }).click()
  await expect(panel).toHaveCount(0)
}

test('a theme and the changes made to it are remembered', async ({ page }) => {
  await freshPage(page, 'Dressed up')
  const html = page.locator('html')
  const doc = page.locator('.tiptap-doc')
  await restyle(page, async (panel) => {
    await panel.getByRole('button', { name: 'Sunday Comic' }).click()
    await expect(html).toHaveAttribute('data-look', 'cartoon')
    await panel.getByRole('tab', { name: 'Make it yours' }).click()
    await panel.getByRole('button', { name: 'Windows' }).click()
    await panel.getByRole('group', { name: 'Writing font' }).getByRole('button', { name: 'Typewriter' }).click()
    await panel.getByRole('button', { name: 'Extra large' }).click()
    await panel.getByLabel('Paper', { exact: true }).fill('#223344')
    await panel.getByLabel('Journal name').fill('My days')
  })
  const check = async () => {
    await expect(html).toHaveAttribute('data-layout', 'windows')
    await expect(html).toHaveAttribute('data-tone', 'dark')
    await expect(doc).toHaveCSS('font-family', /Courier New/)
    await expect(doc).toHaveCSS('line-height', '41px')
  }
  await check()
  await expect(page.locator('.right-topbar .save-status')).toHaveText('Saved')
  await page.reload()
  await page.getByRole('button', { name: 'Open My days' }).click()
  await check()

  // Another theme is untouched by those changes, and they can be taken back.
  await restyle(page, async (panel) => {
    await panel.getByRole('button', { name: 'Dried Roses' }).click()
    await expect(html).toHaveAttribute('data-layout', 'book')
    await panel.getByRole('button', { name: 'Sunday Comic' }).click()
    await expect(html).toHaveAttribute('data-layout', 'windows')
    await panel.getByRole('tab', { name: 'Make it yours' }).click()
    await panel.getByRole('button', { name: /as it was$/ }).click()
    await expect(html).toHaveAttribute('data-layout', 'cards')
  })
})

test('themes can be changed from the cover', async ({ page }) => {
  for (const width of [1300, 390]) {
    await page.setViewportSize({ width, height: 800 })
    await page.goto('/')
    await restyle(page, (panel) => panel.getByRole('button', { name: 'Amber Terminal' }).click())
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'retro-terminal')
    await page.evaluate(() => localStorage.clear())
  }
})

test('a section is added under the writing, ready to fill in', async ({ page }) => {
  await freshPage(page, 'Sections')
  const doc = page.locator('.tiptap-doc')
  await doc.fill('Morning')
  const add = async (name: string) => {
    await page.getByRole('button', { name: 'Sections' }).click()
    await page.getByRole('group', { name: 'Sections' }).getByRole('button', { name }).click()
  }
  await add('To do')
  await page.keyboard.type('Water the plants')
  await expect(doc.locator('li p').first()).toHaveText('Water the plants')
  await add('Words to keep')
  await page.keyboard.type('Slowly')
  await expect(doc.locator('blockquote')).toHaveText('Slowly')
  await expect(doc.locator('h2')).toHaveText(['To do', 'Words to keep'])
  await expect(doc.locator('p').first()).toHaveText('Morning')
})

for (const [width, height] of [[1920, 1000], [1280, 680], [1000, 700], [768, 1024], [390, 800], [340, 640]]) {
  test(`every layout fills a ${width} by ${height} screen`, async ({ page }) => {
    await page.setViewportSize({ width, height })
    await page.emulateMedia({ reducedMotion: 'reduce' })
    const looks = ['Dried Roses', 'Matcha Café', 'Sunday Comic', '90s Desktop', 'Amber Terminal', '70s Poster', 'Exercise Book', 'Yellow Legal Pad', 'Blush Planner']
    await freshPage(page, 'Sized')
    for (const name of looks) {
      await restyle(page, (panel) => panel.getByRole('button', { name }).click())
      const at = `${name} at ${width}`
      for (const tab of ['Calendar', 'Write']) {
        const button = page.getByRole('button', { name: tab, exact: true })
        if (tab === 'Write' && !(await button.isVisible())) continue
        await button.click()
        const seen = await page.evaluate(() => {
          const visible = (selector: string) => [...document.querySelectorAll(selector)].filter((el) => el.getClientRects().length)
          const frame = document.querySelector('.book-cover-frame')!.getBoundingClientRect()
          return {
            spill: visible('.page').map((el) => el.scrollWidth - el.clientWidth),
            outside: visible('.ribbon-tab, .themes-btn, .insert-btn, .brand, .right-topbar button').filter((el) => {
              const box = el.getBoundingClientRect()
              return box.left < 0 || box.right > innerWidth + 0.5 || box.top < 0 || box.bottom > innerHeight + 0.5
            }).map((el) => `${el.className} ${el.textContent} ${JSON.stringify(el.getBoundingClientRect())}`),
            cut: visible('.tab-name, .insert-btn').filter((el) => el.scrollWidth > el.clientWidth + 1).length,
            used: (frame.width * frame.height) / (innerWidth * innerHeight)
          }
        })
        expect(Math.max(...seen.spill), at).toBeLessThanOrEqual(0)
        expect(seen.outside, at).toEqual([])
        expect(seen.cut, at).toBe(0)
        expect(seen.used, at).toBeGreaterThan(0.77)
      }
    }
  })
}

test('journals stand on a shelf, each with its own pages, name and look', async ({ page, request }) => {
  const shelf = page.getByRole('navigation', { name: 'Your journals' })
  const html = page.locator('html')
  await page.goto('/')
  const before = (await (await request.get('/api/entries')).json()).length
  const look = await html.getAttribute('data-theme')
  await shelf.getByRole('button', { name: 'New journal' }).click()
  await page.getByLabel('Name of the new journal').fill('Garden')
  await page.getByRole('button', { name: 'Make journal' }).click()
  await expect(html).not.toHaveAttribute('data-theme', look!)
  await page.getByRole('button', { name: 'Open Garden' }).click()
  await page.getByPlaceholder('Title this page…').fill('Tomatoes')
  await expect(page.locator('.right-topbar .save-status')).toHaveText('Saved')

  // It is still the open journal after a reload, and its pages stay out of the first one.
  await page.reload()
  await page.getByRole('button', { name: 'Open Garden' }).click()
  await expect(page.getByPlaceholder('Title this page…')).toHaveValue('Tomatoes')
  await expect(page.getByRole('button', { name: 'Goals' })).toHaveCount(0)
  await page.getByRole('button', { name: 'Close book' }).click()
  await page.getByRole('button', { name: 'Rename Garden' }).click()
  await page.getByLabel('Journal name').fill('Balcony')
  await page.getByRole('button', { name: 'Done' }).click()
  await shelf.getByRole('button', { name: 'Reminis' }).click()
  await expect(html).toHaveAttribute('data-theme', look!)
  await expect(page.getByRole('button', { name: 'Delete Reminis' })).toHaveCount(0)
  await page.getByRole('button', { name: 'Open Reminis' }).click()
  await page.getByRole('button', { name: 'Search' }).click()
  await page.getByPlaceholder('Search words in your pages…').fill('Tomatoes')
  await expect(page.getByText('No matching pages found.')).toBeVisible()
  await page.getByRole('button', { name: 'Close book' }).click()
  expect((await (await request.get('/api/entries')).json()).length).toBeLessThanOrEqual(before + 1)

  await shelf.getByRole('button', { name: 'Balcony' }).click()
  await page.getByRole('button', { name: 'Delete Balcony' }).click()
  await expect(page.getByText('and its 1 page?')).toBeVisible()
  await page.getByRole('button', { name: 'Delete', exact: true }).click()
  await expect(page.getByRole('button', { name: 'Open Reminis' })).toBeVisible()
  await expect(shelf.getByRole('button', { name: 'Balcony' })).toHaveCount(0)
  await page.getByRole('button', { name: 'Undo' }).click()
  await shelf.getByRole('button', { name: 'Balcony' }).click()
  await page.getByRole('button', { name: 'Open Balcony' }).click()
  await expect(page.getByPlaceholder('Title this page…')).toHaveValue('Tomatoes')
})

test('a fitness journal counts goals by day and week', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('button', { name: 'New journal' }).click()
  await page.getByText('Fitness', { exact: true }).click()
  await page.getByRole('button', { name: 'Make journal' }).click()
  await page.getByRole('button', { name: 'Open Fitness' }).click()
  await expect(page.locator('.tiptap-doc')).toContainText('What I did today')
  const card = (name: string) => page.locator('.goal-card', { hasText: name })

  for (let i = 0; i < 4; i++) await page.getByRole('button', { name: 'More: Move' }).click()
  await expect(card('Move')).toContainText('20 of 30 minutes')
  await page.getByLabel('Walk: amount').fill('7200')
  await page.keyboard.press('Enter')
  await expect(card('Walk')).toHaveClass(/done/)
  await page.getByRole('button', { name: 'Work out done' }).click()
  await expect(card('Work out')).toContainText('1 of 3 this week')
  await expect(page.getByText('1 of 3 reached')).toBeVisible()
  await page.getByRole('button', { name: 'Day before' }).click()
  await expect(card('Walk')).toContainText('0 of 7,000 steps')
  await page.getByLabel('Walk: amount').fill('8000')
  await page.keyboard.press('Enter')
  await expect(card('Walk')).toContainText('2 days')
  await page.getByRole('button', { name: 'Day after' }).click()

  // A goal of one's own, then changed, removed and brought back.
  await page.getByRole('button', { name: 'Add a goal' }).click()
  await page.getByLabel('Goal', { exact: true }).fill('Swim')
  await page.getByLabel('How much').fill('2.5')
  await page.getByLabel('Counted in').fill('km')
  await page.getByLabel('How often').selectOption('week')
  await page.getByRole('button', { name: 'Save goal' }).click()
  await expect(card('Swim')).toContainText('0 of 2.5 km this week')
  await page.getByRole('button', { name: 'Change Swim' }).click()
  await page.getByLabel('How much').fill('3')
  await page.getByRole('button', { name: 'Save goal' }).click()
  await expect(card('Swim')).toContainText('0 of 3 km')
  await page.getByRole('button', { name: 'Change Swim' }).click()
  await page.getByRole('button', { name: 'Remove' }).click()
  await expect(card('Swim')).toHaveCount(0)
  await page.getByRole('button', { name: 'Undo' }).click()
  await expect(card('Swim')).toHaveCount(1)

  await page.reload()
  await page.setViewportSize({ width: 340, height: 720 })
  await page.getByRole('button', { name: 'Open Fitness' }).click()
  await expect(card('Move')).toContainText('20 of 30 minutes')
  await expect(page.locator('.opening')).toHaveCount(0)
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBe(0)
  for (const button of await page.locator('.goal-card button').all()) {
    const box = (await button.boundingBox())!
    expect(box.x + box.width).toBeLessThanOrEqual(340)
  }
})

test('a name kept in the browser by an older version moves to the journal', async ({ page }) => {
  await page.addInitScript(() => {
    if (!sessionStorage.getItem('once')) localStorage.setItem('journal-style', JSON.stringify({ themeId: 'winter', name: 'Old name', emblem: '🌙' }))
    sessionStorage.setItem('once', '1')
  })
  await page.goto('/')
  await expect(page.getByRole('button', { name: 'Open Old name' })).toContainText('🌙')
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'winter')
  expect(await page.evaluate(() => localStorage.getItem('journal-style'))).not.toContain('Old name')
})
