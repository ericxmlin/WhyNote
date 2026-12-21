import { existsSync } from 'node:fs'
import { chromium } from 'playwright'
import assert from 'node:assert/strict'

const browser = await chromium.launch({
  executablePath:
    process.env.CHROMIUM_PATH || (existsSync('/usr/bin/chromium') ? '/usr/bin/chromium' : undefined),
  headless: true,
})
const page = await browser.newPage({
  viewport: { width: 375, height: 778 },
  isMobile: true,
  hasTouch: true,
  // Force an unrelated locale to check that WhyBook still defaults to English.
  locale: 'zh-CN',
  reducedMotion: 'reduce',
})
const errors = []
page.on('pageerror', (e) => errors.push(e.message))
page.setDefaultTimeout(9000)
const dialog = page.getByRole('dialog')
const btn = (name, scope = page) =>
  scope.getByRole('button', { name, exact: typeof name === 'string' }).first()
const click = async (name, scope) => btn(name, scope).click()
const choose = (name) => click(name, dialog)
const toggle = (name) => dialog.getByRole('switch', { name })
const check = async (label) => {
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false, label)
  if (await dialog.count()) {
    const overflow = await dialog.evaluate((e) =>
      [...e.querySelectorAll('div,button,label')]
        .filter((node) => node.clientWidth && node.scrollWidth > node.clientWidth + 2)
        .map((node) => node.className),
    )
    assert.deepEqual(overflow, [], label)
  }
  assert.doesNotMatch(await page.locator('body').innerText(), /[\u3400-\u9fff]/, label)
  if (process.env.WHYBOOK_COURSE_SHOTS)
    await page.screenshot({ path: process.env.WHYBOOK_COURSE_SHOTS + '/' + label + '.png' })
}
const url = process.env.WHYBOOK_URL || 'http://127.0.0.1:4173/'
try {
  await page.goto(new URL('#setup', url).href)
  await dialog.getByText('Every mistake has a why.').waitFor()
  await check('welcome')
  await choose('Get Started')
  await check('systems')
  await choose('Advanced Placement (AP)')
  await choose('Mainland China Primary School')
  await choose('Custom Curriculum')
  await choose('Continue')
  await choose('Grade 12')
  await choose('Grade 5')
  await dialog.getByLabel('Custom grade').fill('Level 4')
  await check('grades')
  await choose('Continue')
  const search = dialog.getByLabel('Search courses')
  await search.fill('chem')
  await choose('AP Chemistry')
  await search.fill('')
  await choose('AP Calculus BC')
  await choose('Mathematics')
  await dialog.getByLabel('Mathematics textbook').selectOption('Jiangsu Education')
  await dialog.getByLabel('Custom course name').fill('Astronomy')
  await choose('Add')
  await check('subjects')
  await choose('Continue')
  assert.equal(await btn('Detailed Explanation', dialog).getAttribute('aria-pressed'), 'true')
  assert.equal(await toggle('Enable enhanced contrast').getAttribute('aria-checked'), 'true')
  await toggle('Enable enhanced contrast').click()
  await check('preferences')
  await dialog.locator('select').first().selectOption('ap-chemistry')
  await toggle('Customize AI for this course').click()
  await choose('Guided Learning')
  await choose('Finish setup')
  await dialog.waitFor({ state: 'hidden' })
  await page.goto(new URL('/', url).href)
  await click('Profile')
  await check('profile')
  await click('Edit')
  await dialog.getByLabel('Display name').fill('Riley')
  await dialog.getByLabel('Change photo').setInputFiles('public/icon-192.png')
  await dialog.locator('img.avatar[src^="data:image/"]').waitFor()
  await choose('Save')
  await dialog.waitFor({ state: 'hidden' })
  await click(/^Courses/)
  await check('courses')
  await choose(/^AP Chemistry.*Grade 12/)
  assert.equal(await btn('Guided Learning', dialog).getAttribute('aria-pressed'), 'true')
  await choose('Grade 11')
  await choose('Done')
  await choose(/^Mathematics.*Grade 5.*Jiangsu Education/)
  await choose('Grade 6')
  await choose('Done')
  await choose(/^Astronomy.*Level 4/)
  await choose('Done')
  await choose('Add courses')
  await choose('Middle School')
  await choose('Continue')
  await choose('Grade 8')
  await choose('Continue')
  await choose(/Middle School Mathematics/)
  await choose('Add selected')
  await choose('Save')
  await dialog.waitFor({ state: 'hidden' })
  await page.reload()
  await click('Profile')
  await page.getByRole('heading', { name: 'Riley' }).waitFor()
  await page.locator('.profile-head img[src^="data:image/"]').waitFor()
  await click(/^Courses/)
  await btn(/^AP Chemistry.*Grade 11/, dialog).waitFor()
  await btn(/^Mathematics.*Grade 6/, dialog).waitFor()
  await btn(/^Middle School Mathematics.*Grade 8/, dialog).waitFor()
  await choose('Close')
  await click('AI preferences')
  assert.equal(await toggle('Enable enhanced contrast').getAttribute('aria-checked'), 'false')
  await toggle('Enable enhanced contrast').click()
  await choose('Save')
  await dialog.waitFor({ state: 'hidden' })
  await click(/^Appearance/)
  await choose('Dark')
  await dialog.waitFor({ state: 'hidden' })
  await click('Data & privacy')
  await check('privacy')
  await choose('Close')
  await click(/^Sign In/)
  await dialog.getByText(/Sign-in and cloud sync are unavailable/).waitFor()
  await choose('Continue as Guest')
  await page.setViewportSize({ width: 320, height: 568 })
  await click('Learning setup')
  await check('compact')
  await choose('Continue as Guest')
  await dialog.waitFor({ state: 'hidden' })
  assert.deepEqual(errors, [])
  console.log(
    'PASS · English onboarding, profile and avatar, grades, custom courses, search, preferences, persistence, privacy, guest access and compact layout',
  )
} catch (e) {
  console.error(e.message, errors)
  process.exitCode = 1
} finally {
  await browser.close()
}
