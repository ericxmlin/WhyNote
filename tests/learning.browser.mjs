// An isolated browser, synthetic worksheet and mock personal gateway. No service credentials.
import { chromium } from 'playwright'
import { createServer } from 'vite'
import { existsSync } from 'node:fs'
import assert from 'node:assert/strict'
const gateway = 'https://personal.test.invalid'
process.env.VITE_PERSONAL_API_URL = gateway
process.env.VITE_MODE = 'demo'
const local = await createServer({
  server: { host: '127.0.0.1', port: 4189, strictPort: true, hmr: false, watch: null },
})
await local.listen()
const browser = await chromium.launch({
  executablePath:
    process.env.CHROMIUM_PATH || (existsSync('/usr/bin/chromium') ? '/usr/bin/chromium' : undefined),
})
const page = await browser.newPage({ viewport: { width: 1250, height: 860 } })
const key = 'wb_' + 'x'.repeat(88)
const errors = [],
  sent = []
const scan = {
  title: 'Net force',
  body: 'Find the acceleration of a 2 kg cart under a net force of 8 N.',
  myWork: 'a = 8 × 2',
  myAnswer: '16',
  answer: '',
  options: [],
  unit: 'Forces',
  concepts: ['Force'],
  topic: 'Newton’s second law',
  type: 'Short answer',
  difficulty: 2,
  originalLang: 'en',
  objective: 'Find acceleration',
  vocabulary: [],
  diagram: '',
  uncertain: [],
  teacherComments: 'Check the units.',
  courseIds: ['ap-physics-1'],
  suggestedCourse: 'AP Physics 1',
  suggestedCurriculum: 'AP',
  suggestedGrade: 'Grade 11',
}
const analysis = {
  diagnosis: {
    version: 1,
    analysisStatus: 'mistake_identified',
    course: 'AP Physics 1',
    topic: scan.topic,
    studentAnswer: '16',
    correctAnswer: '4 m/s²',
    firstIncorrectStep: 1,
    mistakeCategory: 'Formula Misapplication',
    mistakeTitle: 'Divide by the mass',
    evidence: scan.myWork,
    whyItHappened: 'You multiplied force and mass.',
    howToFix: 'Divide force by mass.',
    takeaway: 'Check the dimensions.',
    keyConcepts: ['Net force'],
    needsClarification: false,
    steps: [{ stepNumber: 1, content: scan.myWork, status: 'incorrect', feedback: 'Start from F = ma.' }],
  },
  solution: {
    analysis: 'Use net force.',
    concepts: 'Force',
    approach: 'Rearrange the second law.',
    steps: ['F = ma', 'a = 8 / 2'],
    final: '4 m/s²',
    mistakes: 'Multiplying by mass',
    summary: 'Check units.',
    examAnswer: '4 m/s²',
    hints: ['What is the formula for force?'],
    vocabulary: ['Acceleration'],
    alternatives: [],
    checklist: ['Is the mass in kilograms?'],
  },
}
const button = (name, root = page) => root.getByRole('button', { name, exact: true }).first()
const modal = page.getByRole('dialog')
const click = async (name, root) => {
  if (process.env.VERBOSE) console.log(name)
  await button(name, root).click()
}
try {
  page.on('pageerror', (e) => errors.push(e.message))
  page.setDefaultTimeout(20000)
  await page.route(gateway + '/**', async (r) => {
    const req = r.request()
    const headers = {
      'Access-Control-Allow-Origin': 'http://127.0.0.1:4189',
      'Access-Control-Allow-Headers': 'Authorization, Content-Type',
      'Access-Control-Allow-Methods': 'GET, POST',
    }
    if (req.method() === 'OPTIONS') return r.fulfill({ status: 204, headers })
    const action = req.url().split('/').pop()
    if (action === 'providers') return r.fulfill({ headers, json: { providers: [{ id: 'openai' }] } })
    assert.equal(req.headers().authorization, 'Bearer ' + key)
    if (action === 'test')
      return r.fulfill({
        headers,
        json: { models: [{ id: 'mock-vision', image: true, text: true, structured: true, reasoning: true }] },
      })
    const payload = req.postDataJSON()
    sent.push({ action, ...payload.input })
    if (action === 'recognize') return r.fulfill({ headers, json: scan })
    if (sent.length === 2) return r.fulfill({ status: 429, headers, json: { error: 'quota' } })
    if (sent.length === 3) return r.fulfill({ headers, json: { diagnosis: { untrusted: true } } })
    if (sent.length === 5) return r.fulfill({ status: 401, headers, json: { error: 'invalid_key' } })
    return r.fulfill({ headers, json: analysis })
  })
  await page.goto('http://127.0.0.1:4189/')
  await click('Profile')
  await click('AI Settings')
  await page.getByLabel('Gateway API Key').fill(key)
  await click('Test Connection')
  await click('Connect AI')
  await click('Close', modal)
  await click('Home')
  await page.evaluate(async () => {
    const c = document.createElement('canvas')
    c.width = 800
    c.height = 500
    const g = c.getContext('2d')
    g.fillStyle = 'white'
    g.fillRect(0, 0, 800, 500)
    g.fillStyle = 'black'
    g.font = '26px sans-serif'
    g.fillText('8 N, 2 kg. Find acceleration.', 100, 160)
    g.fillText('a = 8 × 2', 100, 240)
    const f = await new Promise((r) => c.toBlob(r, 'image/png'))
    const d = new DataTransfer()
    d.items.add(new File([f], 'example.png', { type: 'image/png' }))
    window.dispatchEvent(new ClipboardEvent('paste', { clipboardData: d, bubbles: true, cancelable: true }))
  })
  await click('Confirm image')
  await click('Read Photos')
  await modal.getByText('I reviewed the processed photos').waitFor()
  const preview = await modal.getByRole('img').first().getAttribute('src')
  assert(await button('Agree and Continue', modal).isDisabled())
  await click('Cancel', modal)
  assert.equal(sent.length, 0)
  await click('Read Photos')
  await modal.getByLabel('I reviewed the processed photos').check()
  await click('Agree and Continue', modal)
  await button('Confirm text').waitFor()
  assert.equal(sent.length, 1)
  assert.equal(sent[0].image, preview)
  assert(!('original' in sent[0]))
  await click('Confirm text')
  await page.getByText('Notes and source', { exact: true }).click()
  await page.getByLabel('Personal notes').fill('private memo')
  for (const error of [/quota or balance/, /response was incomplete/, null]) {
    await click('Analyze My Mistake')
    assert.equal(await modal.getByLabel('Include processed photos').isChecked(), false)
    await click('Agree and Continue', modal)
    if (error) {
      await page.getByText(error).first().waitFor()
      assert.equal(await page.getByLabel('My work', { exact: true }).inputValue(), scan.myWork)
      assert.equal(await page.getByLabel('Personal notes').inputValue(), 'private memo')
      assert.equal(await page.locator('.ed-photo > img').count(), 1)
      assert(await button('Save Without Analysis').isEnabled())
    }
  }
  await page.locator('.dt-root').waitFor()
  await page.getByText('Divide by the mass', { exact: true }).first().waitFor()
  assert.equal(sent.length, 4)
  for (const record of sent.slice(1)) {
    assert.equal(record.action, 'diagnose')
    assert(!record.image && !record.photos.length)
    assert(!JSON.stringify(record).includes('private memo'))
    assert.equal(record.teacherComments, scan.teacherComments)
  }
  await click('Edit question')
  const editText = 'Edited work saved after an expired token'
  await page.getByLabel('My work', { exact: true }).fill(editText)
  await click('Analyze My Mistake')
  await click('Agree and Continue', modal)
  await page
    .getByText(/key is invalid or expired/)
    .first()
    .waitFor()
  assert.equal(sent.length, 5)
  await page.reload()
  await page.locator('.recent-question').first().click()
  await click('Edit question')
  await click('Resume edit', modal)
  assert.equal(await page.getByLabel('My work', { exact: true }).inputValue(), editText)
  assert.equal(await page.locator('.ed-photo > img').count(), 1)
  await click('Save Changes')
  await page.locator('.dt-root').waitFor()
  assert.deepEqual(errors, [])
  console.log(
    'PASS paste, one-use photo consent, OCR confirmation, text-only analysis, quota and malformed reply recovery, feedback',
  )
} catch (e) {
  if (process.env.VERBOSE) console.log((await page.locator('body').innerText()).slice(-800))
  throw e
} finally {
  await browser.close()
  await local.close()
}
