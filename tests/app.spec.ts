import { expect, test, type Page } from '@playwright/test'
import { readFileSync } from 'node:fs'

const title = 'Title this page…'

/** Starts a page and waits until it has replaced the one before it. */
async function newPage(page: Page): Promise<void> {
  const before = page.locator('.page-right [data-old]')
  await page.getByPlaceholder(title).evaluate((el) => el.setAttribute('data-old', ''))
  await page.getByRole('button', { name: 'New page' }).click()
  await expect(before).toHaveCount(0)
}

test('write, keep a version, change it, compare, restore, and reload', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('button', { name: 'Open Reminis' }).click()
  await newPage(page)
  await page.getByPlaceholder(title).fill('River walk')
  await page.locator('.tiptap-doc').fill('The water was cold.')

  await page.getByRole('button', { name: 'History' }).click()
  await page.getByPlaceholder('Name this version…').fill('First draft')
  await page.getByRole('button', { name: 'Save', exact: true }).click()
  await expect(page.getByText('Saved version “First draft”.')).toBeVisible()

  // Opening a version straight after typing must keep what was just typed.
  await page.locator('.tiptap-doc').fill('The water was warm.')
  await page.getByRole('button', { name: /^First draft/ }).click()
  await page.getByRole('button', { name: 'Changes since' }).click()
  await expect(page.locator('ins')).toHaveText('warm')
  await expect(page.locator('del')).toHaveText('cold')

  await page.getByRole('button', { name: 'Restore this version' }).click()
  await expect(page.locator('.tiptap-doc')).toHaveText('The water was cold.')
  await page.reload()
  await page.getByRole('button', { name: 'Open Reminis' }).click()
  await expect(page.getByPlaceholder(title)).toHaveValue('River walk')
  await expect(page.locator('.tiptap-doc')).toHaveText('The water was cold.')
})

test('deleting right after typing, then undoing, loses nothing', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('button', { name: 'Open Reminis' }).click()
  await newPage(page)
  await page.getByPlaceholder(title).fill('Nearly lost')
  await page.getByRole('button', { name: 'Delete' }).click()
  await page.getByRole('button', { name: 'Undo' }).click()
  await expect(page.getByPlaceholder(title)).toHaveValue('Nearly lost')
})

test('words typed while another page is opening are kept', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('button', { name: 'Open Reminis' }).click()
  await newPage(page)
  await page.route('**/api/entries', async (route) => {
    if (route.request().method() === 'POST') await new Promise((done) => setTimeout(done, 500))
    await route.continue()
  })
  await page.getByRole('button', { name: 'New page' }).click()
  await page.getByPlaceholder(title).fill('Typed in the gap')
  await expect(page.getByPlaceholder(title)).toHaveValue('')
  await page.getByRole('button', { name: 'Calendar' }).click()
  await expect(page.locator('.entry-card', { hasText: 'Typed in the gap' })).toHaveCount(1)
})

test('templates, tags, search, photos and backup', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('button', { name: 'Open Reminis' }).click()
  await page.getByRole('button', { name: 'Templates' }).click()
  await page.locator('.template-card', { hasText: 'Gratitude' }).getByRole('button', { name: 'Use today' }).click()
  await expect(page.locator('.tiptap-doc')).toContainText('Three things I am grateful for')
  await page.getByPlaceholder(title).fill('Thankful')
  await page.getByPlaceholder('Add a tag…').fill('family')
  await page.getByRole('button', { name: 'Add', exact: true }).click()

  const png = await page.evaluate(async () => {
    const canvas = new OffscreenCanvas(40, 30)
    canvas.getContext('2d')!.fillRect(0, 0, 40, 30)
    return [...new Uint8Array(await (await canvas.convertToBlob({ type: 'image/png' })).arrayBuffer())]
  })
  await page.locator('.editor-toolbar input[type=file]').setInputFiles({ name: 'p.png', mimeType: 'image/png', buffer: Buffer.from(png) })
  const photo = page.locator('.tiptap-doc img')
  await expect.poll(() => photo.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBe(40)

  await page.getByRole('button', { name: 'Backup' }).click()
  const downloading = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Save a backup' }).click()
  const zip = await (await downloading).path()
  await page.getByLabel('Backup file').setInputFiles({ name: 'journal.zip', mimeType: 'application/zip', buffer: readFileSync(zip) })
  await expect(page.getByText(/Added 0 pages, skipped \d+ already here/)).toBeVisible()

  await page.getByRole('button', { name: 'Search' }).click()
  await page.getByLabel('Filter by tag').selectOption('family')
  await expect(page.locator('.search-results .entry-card')).toHaveText([/Thankful/])
})

test('a stopped server is reported, and the writing is saved once it returns', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('button', { name: 'Open Reminis' }).click()
  await newPage(page)
  await page.route('**/api/entries/*', (route) => route.abort())
  await page.getByPlaceholder(title).fill('Patient')
  await expect(page.getByText('Could not save — retrying').first()).toBeVisible()
  await page.unroute('**/api/entries/*')
  await expect(page.getByText('Saved', { exact: true }).first()).toBeVisible({ timeout: 10_000 })
})

test('pages turn with the buttons and the keyboard', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('button', { name: 'Open Reminis' }).click()
  await newPage(page)
  await page.getByPlaceholder(title).fill('First leaf')
  await newPage(page)
  await page.getByPlaceholder(title).fill('Second leaf')
  await page.getByRole('button', { name: 'Earlier page' }).click()
  await expect(page.getByPlaceholder(title)).toHaveValue('First leaf')
  await page.getByPlaceholder(title).press('Alt+ArrowRight')
  await expect(page.getByPlaceholder(title)).toHaveValue('Second leaf')
  await page.getByRole('button', { name: 'Calendar' }).focus()
  await page.keyboard.press('PageUp')
  await expect(page.getByPlaceholder(title)).toHaveValue('First leaf')
})

test('a phone shows one whole page at a time', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 800 })
  await page.goto('/')
  await page.getByRole('button', { name: 'Open Reminis' }).click()
  await newPage(page)
  await page.getByPlaceholder(title).fill('Pocket page')
  await page.getByRole('button', { name: 'Calendar' }).click()
  await expect(page.getByPlaceholder(title)).toBeHidden()
  const overflow = await page
    .locator('.page-left')
    .evaluate((el) => [el.scrollWidth - el.clientWidth, el.getBoundingClientRect().right - window.innerWidth])
  expect(overflow[0]).toBeLessThanOrEqual(0)
  expect(overflow[1]).toBeLessThanOrEqual(0)
  await page.locator('.entry-card', { hasText: 'Pocket page' }).click()
  await expect(page.getByPlaceholder(title)).toHaveValue('Pocket page')
  await expect(page.locator('.page-left')).toBeHidden()
})

test('look', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 })
  await page.goto('/')
  await page.screenshot({ path: 'test-results/shots/cover.png' })
  await page.getByRole('button', { name: 'Open Reminis' }).click()
  await page.waitForTimeout(900)
  await page.screenshot({ path: 'test-results/shots/page.png' })
  await page.getByRole('button', { name: 'Calendar' }).click()
  await page.screenshot({ path: 'test-results/shots/calendar.png' })
  await page.setViewportSize({ width: 390, height: 800 })
  await page.screenshot({ path: 'test-results/shots/phone.png', fullPage: true })
  await page.getByRole('button', { name: 'Write', exact: true }).click()
  await page.waitForTimeout(600)
  await page.screenshot({ path: 'test-results/shots/phone-write.png' })
})
