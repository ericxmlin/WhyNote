// Run against a local WhyBook demo with a NEW anonymous browser context.
// WHYBOOK_URL=http://127.0.0.1:4173 CHROMIUM_PATH=/usr/bin/chromium node tests/image.browser.mjs
// Browser permissions apply only to Chromium's built-in synthetic camera.
import assert from 'node:assert/strict'
import { existsSync } from 'node:fs'
import { chromium } from 'playwright'

const url = process.env.WHYBOOK_URL || 'http://127.0.0.1:4173'
const executablePath =
  process.env.CHROMIUM_PATH || (existsSync('/usr/bin/chromium') ? '/usr/bin/chromium' : undefined)
const browser = await chromium.launch({
  executablePath,
  args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'],
})
const failures = []
const mobile = { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, locale: 'en-US' }

async function launch(options = mobile) {
  const page = await browser.newPage(options)
  page.setDefaultTimeout(25_000)
  page.on('pageerror', (err) => failures.push(err.message))
  await page.goto(url)
  await page.locator('.hero-actions').waitFor()
  return page
}

const button = (page, name) => page.getByRole('button', { name, exact: true })

// Original synthetic worksheet. No personal images or model calls.
async function worksheet(page, answer = false) {
  const png = await page.evaluate((answer) => {
    const canvas = document.createElement('canvas')
    canvas.width = 1200
    canvas.height = 900
    const ctx = canvas.getContext('2d')
    ctx.fillStyle = '#837361'
    ctx.fillRect(0, 0, canvas.width, canvas.height)
    ctx.fillStyle = '#eee'
    ctx.beginPath()
    ctx.moveTo(100, 130)
    ctx.lineTo(1150, 100)
    ctx.lineTo(1070, 800)
    ctx.lineTo(150, 810)
    ctx.closePath()
    ctx.fill()
    ctx.fillStyle = '#444'
    ctx.font = '42px sans-serif'
    if (answer) {
      ctx.fillText('My answer is 5.', 235, 400)
      return canvas.toDataURL()
    }
    ctx.fillText('Find the hypotenuse of the right triangle.', 180, 280)
    ctx.beginPath()
    ctx.moveTo(320, 700)
    ctx.lineTo(760, 700)
    ctx.lineTo(760, 380)
    ctx.closePath()
    ctx.strokeStyle = 'blue'
    ctx.lineWidth = 3
    ctx.stroke()
    ctx.fillText('4', 530, 750)
    ctx.fillText('3', 797, 560)
    ctx.fillText('?', 472, 548)
    return canvas.toDataURL()
  }, answer)
  return {
    name: answer ? 'answer.png' : 'question.png',
    mimeType: 'image/png',
    buffer: Buffer.from(png.split(',')[1], 'base64'),
  }
}

async function camera() {
  const page = await launch()
  await page.locator('.big-scan').click()
  await button(page.locator('.scan-sheet'), 'Capture').click()
  await button(page, 'Move corner 1').waitFor()
  await button(page, 'Retake').click()
  await button(page.locator('.scan-sheet'), 'Capture').waitFor()
  await page.keyboard.press('Escape')
  await page.locator('.scan-overlay').waitFor({ state: 'hidden' })
  await page.evaluate(() => {
    Object.defineProperty(navigator.mediaDevices, 'getUserMedia', {
      value: () => Promise.reject(new DOMException('Denied', 'NotAllowedError')),
    })
  })
  await page.locator('.big-scan').click()
  await page.getByText('Camera unavailable').waitFor()
  await button(page, 'Gallery').click()
  await button(page, 'Choose image').waitFor()
  await page.close()
}

async function gallery() {
  const page = await launch()
  await button(page.locator('.hero-actions'), 'Import Photo').click()
  const photo = await worksheet(page)
  const picker = page.locator('.scan-sheet input[type=file]').first()
  await picker.setInputFiles({ ...photo, buffer: Buffer.from('<svg/>') })
  await page.locator('.scan-error').waitFor()
  await picker.setInputFiles(photo)
  const corner = button(page, 'Move corner 1')
  await corner.waitFor()
  await page.locator('.scan-area img').evaluate((img) => img.decode())
  for (const [width, height] of [
    [320, 568],
    [768, 820],
    [1200, 800],
    [390, 844],
  ]) {
    await page.setViewportSize({ width, height })
    const dims = await page.locator('.scan-sheet').evaluate(async (sheet) => {
      await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)))
      return [sheet.clientWidth, sheet.scrollWidth, sheet.clientHeight, sheet.scrollHeight]
    })
    assert.equal(dims[0], dims[1], 'Horizontal overflow at ' + width)
    assert.equal(dims[2], dims[3], 'Vertical overflow at ' + width)
  }
  const settle = async () =>
    corner.evaluate(async (el) => {
      await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)))
      await Promise.allSettled(el.getAnimations().map((a) => a.finished))
    })
  await settle()
  const box = await corner.boundingBox()
  await page.mouse.move(box.x + 20, box.y + 20)
  await page.mouse.down()
  await page.mouse.move(box.x + 42, box.y + 38)
  await page.mouse.up()
  await settle()
  assert.ok(Math.abs((await corner.boundingBox()).x - box.x - 22) < 2)
  for (const label of [
    'Rotate',
    'Zoom in',
    'Zoom out',
    'Auto crop',
    'Document',
    'Smart Enhance',
    'Confirm image',
  ]) {
    await button(page.locator('.scan-sheet'), label).click()
  }
  await page.getByRole('heading', { name: 'Review Question' }).waitFor()
  assert.equal(await page.getByLabel('Question text').inputValue(), '', 'Demo must not invent OCR text')
  const editor = page.locator('.ed-root')
  await editor.getByText('Photo recognition is off.', { exact: false }).waitFor()
  const role = editor.getByRole('combobox', { name: 'Photo role' })
  await role.selectOption('question')
  const image = editor.locator('.ed-photo > img')
  const size = () =>
    image.evaluate(async (img) => {
      await img.decode()
      return [img.naturalWidth, img.naturalHeight]
    })
  const primaryEnhanced = await image.getAttribute('src')
  const [w, h] = await size()
  assert.ok(w < h, 'Rotation should make the landscape crop portrait')
  await button(page, 'Original').click()
  assert.deepEqual(await size(), [1200, 900], 'Original must not be cropped or rotated')
  const primaryOriginal = await image.getAttribute('src')
  await editor.getByLabel('Title', { exact: true }).fill('Photo persistence check')
  await button(editor, 'Add Photo').click()
  await button(page.locator('dialog[open]'), 'Import Photo').click()
  await picker.setInputFiles(await worksheet(page, true))
  await corner.waitFor()
  await button(page.locator('.scan-sheet'), 'Confirm image').click()
  await button(editor, 'Photo 2 · My work').waitFor()
  assert.equal(await role.inputValue(), 'working')
  await role.selectOption('answer')
  await button(editor, 'Photo 2 · My answer').waitFor()
  const answerEnhanced = await image.getAttribute('src')
  await button(editor, 'Original').click()
  const answerOriginal = await image.getAttribute('src')
  assert.ok(
    primaryOriginal !== answerOriginal && primaryEnhanced !== answerEnhanced,
    'Each photo should remain distinct',
  )
  assert.equal(await editor.getByLabel('Title', { exact: true }).inputValue(), 'Photo persistence check')
  assert.equal(
    await editor.getByLabel('Question text').inputValue(),
    '',
    'No synthetic text after attachment',
  )
  assert.equal(await button(editor, 'Read Photos').count(), 0)
  assert.equal(await button(editor, 'Analyze My Mistake').count(), 0)
  await button(page, 'Save Without Analysis').click()
  await page.locator('.ed-root').waitFor({ state: 'hidden' })
  await page.reload()
  await page.locator('.recent-question').filter({ hasText: 'Photo persistence check' }).click()
  for (const [label, original, enhanced] of [
    ['Question photo', primaryOriginal, primaryEnhanced],
    ['Student answer', answerOriginal, answerEnhanced],
  ]) {
    const gallery = page
      .locator('.dt-images')
      .filter({ has: page.getByRole('img', { name: label, exact: true }) })
    const photo = gallery.getByRole('img', { name: label, exact: true })
    await photo.waitFor()
    assert.ok((await photo.getAttribute('src')) === enhanced, 'Enhanced version persisted for ' + label)
    await button(gallery, 'Original').click()
    assert.ok((await photo.getAttribute('src')) === original, 'Original version persisted for ' + label)
    await button(gallery, 'Enhanced').click()
    assert.ok((await photo.getAttribute('src')) === enhanced, 'Enhanced view restored for ' + label)
    await photo.click()
    const viewer = page.locator('.dt-viewer')
    await button(viewer, 'Zoom in').click()
    assert.equal(await button(viewer, 'Reset zoom').innerText(), '150%')
    await button(viewer, 'Close').click()
  }
  assert.equal(await page.getByText('Sample AI Analysis', { exact: true }).count(), 0)
  await page.close()
}

async function desktopImport() {
  const page = await launch({ viewport: { width: 1280, height: 840 } })
  await page.locator('.recent-question').first().click()
  const left = await page.locator('.dt-question').boundingBox()
  const right = await page.locator('.dt-diagnosis').boundingBox()
  assert.ok(left.x + left.width <= right.x, 'The question and analysis should appear side by side')
  await button(page, 'Back').click()
  await button(page, 'Enter Manually').click()
  const editor = page.locator('.ed-root')
  const photo = await worksheet(page)
  await editor.evaluate((container, data) => {
    const items = new DataTransfer()
    items.items.add(
      new File([Uint8Array.from(atob(data), (c) => c.charCodeAt(0))], 'clip.png', { type: 'image/png' }),
    )
    container.dispatchEvent(
      new ClipboardEvent('paste', { clipboardData: items, bubbles: true, cancelable: true }),
    )
  }, photo.buffer.toString('base64'))
  const scan = page.locator('.scan-sheet')
  await button(scan, 'Confirm image').click()
  const image = editor.locator('.ed-photo > img')
  await button(editor, 'Original').click()
  const original = await image.getAttribute('src')
  await button(editor, 'Reprocess').click()
  await button(scan, 'Rotate').click()
  await button(scan, 'Confirm image').click()
  await scan.waitFor({ state: 'hidden' })
  assert.equal(await button(editor, 'Enhanced').getAttribute('aria-pressed'), 'true')
  assert.ok((await image.getAttribute('src')) !== original)
  await button(editor, 'Original').click()
  assert.ok((await image.getAttribute('src')) === original, 'Reprocessing must preserve the original')
  await editor.getByLabel('Photo role').selectOption('working')
  await page.setViewportSize({ width: 320, height: 568 })
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false)
  await page.keyboard.press('Control+s')
  await button(page, 'View details').click()
  await page.locator('.dt-question img').waitFor()
  await page.close()
}

try {
  await camera()
  await gallery()
  await desktopImport()
  assert.deepEqual(failures, [])
  console.log(
    'Image workflow passed: mock camera, permissions, validation, crop, rotation, filters, multiple photos, clipboard, reprocessing, desktop layout, keyboard save, and persistent original and enhanced images.',
  )
} finally {
  await browser.close()
}
