// The persistent browser profile is a private, disposable test fixture.
import { chromium } from 'playwright'
import { existsSync, mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import assert from 'node:assert/strict'
const url = process.env.WHYBOOK_URL || 'http://127.0.0.1:4173'
const dir = mkdtempSync(join(tmpdir(), 'whybook-browser-'))
const errors = []
let context, page
const btn = (name, base = page) => base.getByRole('button', { name, exact: true })
const click = async (name, base) => {
  if (process.env.VERBOSE) console.log('click', name)
  await btn(name, base).first().click()
}
const loc = (css) => page.locator(css)
const label = (name) => page.getByLabel(name, { exact: true })
const text = async (name) => page.getByText(name, { exact: true }).filter({ visible: true }).first().waitFor()
const launch = async () => {
  context = await chromium.launchPersistentContext(dir, {
    executablePath:
      process.env.CHROMIUM_PATH || (existsSync('/usr/bin/chromium') ? '/usr/bin/chromium' : undefined),
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
    locale: 'zh-CN',
    reducedMotion: 'reduce',
  })
  page = context.pages()[0]
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('request', (req) => {
    if (req.url().startsWith('https://') && !req.url().startsWith(url))
      errors.push('External request in demo')
  })
  page.setDefaultTimeout(11000)
  await page.goto(url)
  await loc('.focus-card').waitFor()
}
async function layout() {
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false)
  assert.doesNotMatch(await loc('body').innerText(), /[\u3400-\u9fff]/)
}
const retry = async (value) => {
  await click('Try Again')
  const dlg = page.getByRole('dialog')
  assert.equal(await dlg.locator('.dt-diagnosis').count(), 0)
  await label('New working').fill('Check the endpoints')
  await label('New answer').fill(value)
  await label('Mark as corrected').check()
  await click('Save attempt', dlg)
  await dlg.waitFor({ state: 'hidden' })
  assert.equal(await label('Correction status').inputValue(), 'Corrected')
}
try {
  await launch()
  for (const width of [320, 375, 390, 428, 740, 768, 941, 1024, 1280, 390]) {
    await page.setViewportSize({ width, height: 820 })
    await layout()
    const a = await loc('.import-btn').boundingBox(),
      b = await loc('.pad-art').boundingBox()
    assert.ok(a.x + a.width < b.x + b.width * 0.25, 'Import button covers notebook at ' + width)
  }
  assert.equal(await loc('.progress-ring b').textContent(), '0%')
  assert.equal(await loc('.focus-card').getByRole('button', { name: /Scan/ }).count(), 0)
  assert.ok(await btn('Scan', loc('.bottom')).isVisible())
  await loc('.recent-question').first().click()
  await text('Sample AI Analysis')
  await text('Missing Domain Restriction')
  assert.equal(await loc('.dt-step.correct').count(), 2)
  const error = loc('.dt-step.first')
  await error.locator('button').click()
  await error
    .getByText(/Step 3/)
    .first()
    .waitFor()
  await layout()
  await click('Confirm category')
  await click('Add Note')
  await label('My notes').fill('Check the domain first')
  await click('Save note')
  await retry('0')
  await click('Back')
  assert.equal(await loc('.progress-ring b').textContent(), '0%', 'Samples cannot change weekly stats')
  await click('Enter Manually')
  await label('Title').fill('Signed forces')
  await label('Question text').fill('For a 2 kg mass and a 6 N net force to the right, find $a$.')
  await label('My work').fill('Right is positive.\nI set the force to −6 N.')
  await label('My answer').fill('−3')
  await label('Course').selectOption('ap-physics-1')
  await page.getByText('Answer key', { exact: true }).click()
  await label('Reference answer').fill('3 m/s² to the right')
  await page.getByText('Notes and source', { exact: true }).click()
  await label('Personal notes').fill('Direction check')
  await label('Mistake category').selectOption('Sign Error')
  await click('Favorite')
  await click('Back')
  await loc('.draft').waitFor()
  await page.reload()
  await loc('.draft button').first().click()
  assert.equal(await label('My answer').inputValue(), '−3')
  await click('Save Without Analysis')
  await click('View details')
  await text('Question details')
  assert.equal(await loc('.dt-root .dt-step').count(), 0)
  assert.ok((await loc('.dt-root .katex').count()) > 0)
  await retry('3 m/s²')
  await click('Edit question')
  await label('Title').fill('Signed forces revisited')
  await click('Save Changes')
  await click('Back')
  await text('100%')
  await context.close()
  await launch()
  await text('100%')
  await loc('.recent-question').first().click()
  await text('Direction check')
  await loc('summary').filter({ hasText: 'Retry history' }).click()
  await text('3 m/s²')
  assert.equal(await label('Correction status').inputValue(), 'Corrected')
  await click('Back')
  await click('Favorites', loc('.bottom'))
  await text('Signed forces revisited')
  await click('Notebook', loc('.bottom'))
  await label('Search questions').filter({ visible: true }).fill('direction check')
  await click('Filters')
  const dlg = page.getByRole('dialog')
  await dlg.getByLabel('Correction status').selectOption('Corrected')
  await dlg.getByLabel('Mistake category').selectOption('Sign Error')
  await click('Apply filters')
  assert.equal(await loc('.book:visible .question-row').count(), 1)
  await click('Image view')
  await layout()
  await click('Home', loc('.bottom'))
  await click('Notebook', loc('.bottom'))
  assert.equal(await loc('.book:visible input[type=search]').inputValue(), 'direction check')
  await loc('.book:visible .row-main').first().click()
  await click('Delete question')
  await click('Cancel', dlg)
  await text('Question details')
  await click('Delete question')
  await click('Delete', dlg)
  await text('No matches')
  await click('Home', loc('.bottom'))
  await text('0%')
  await loc('.recent-question').first().click()
  await text('Check the domain first')
  await click('Edit question')
  await label('My work').fill('Changed the original work')
  await click('Save Changes')
  await text('Previous analysis may be outdated')
  await click('Back')
  await click('View all')
  await click('Select')
  await loc('.book:visible .row-main').first().click()
  await click('Delete', loc('.book:visible'))
  await click('Delete', dlg)
  await text('Deleted')
  assert.equal(await loc('.book:visible .question-row').count(), 8)
  assert.deepEqual(errors, [])
  console.log(
    'PASS · demo, layout, analysis, retries, progress, editing, draft, restart, filters, favorites, stale feedback and deletion',
  )
} finally {
  await context?.close()
  rmSync(dir, { recursive: true, force: true })
}
