// All traffic to the synthetic gateway is intercepted. No provider or account is used.
import { chromium } from 'playwright'
import { createServer } from 'vite'
import { existsSync } from 'node:fs'
import assert from 'node:assert/strict'
const api = 'https://personal.test.invalid'
process.env.VITE_PERSONAL_API_URL = api
process.env.VITE_MODE = 'demo'
const server = await createServer({
  server: { host: '127.0.0.1', port: 4188, strictPort: true, hmr: false, watch: null },
})
await server.listen()
const browser = await chromium.launch({
  executablePath:
    process.env.CHROMIUM_PATH || (existsSync('/usr/bin/chromium') ? '/usr/bin/chromium' : undefined),
})
try {
  const page = await browser.newPage({ viewport: { width: 320, height: 660 } })
  page.setDefaultTimeout(20000)
  const pass = 'wb_' + 's'.repeat(102)
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('console', (m) => {
    if (m.text().includes(pass)) errors.push('Credential in console')
  })
  let tests = 0
  await page.route(api + '/**', async (r) => {
    const req = r.request()
    const headers = {
      'Access-Control-Allow-Origin': 'http://127.0.0.1:4188',
      'Access-Control-Allow-Headers': 'Content-Type, Authorization',
      'Access-Control-Allow-Methods': 'GET, POST',
    }
    if (req.method() === 'OPTIONS') return r.fulfill({ status: 204, headers })
    assert(!req.url().includes(pass))
    if (req.url().endsWith('/providers'))
      return r.fulfill({ headers, json: { providers: [{ id: 'openai' }, { id: 'gemini' }] } })
    assert(req.url().endsWith('/test'))
    assert(!req.postData().includes(pass))
    tests++
    if (req.headers().authorization !== 'Bearer ' + pass)
      return r.fulfill({ status: 401, headers, json: { error: 'invalid_key', detail: pass } })
    return r.fulfill({
      headers,
      json: {
        models: [
          { id: 'mock-text', image: false, text: true, structured: true, reasoning: false },
          { id: 'mock-vision', image: true, text: true, structured: true, reasoning: true },
        ],
      },
    })
  })
  const click = async (name, where = page) => where.getByRole('button', { name, exact: true }).first().click()
  const modal = page.getByRole('dialog')
  const open = async () =>
    page
      .getByRole('button', { name: /^AI Settings/ })
      .first()
      .click()
  const field = page.getByLabel('Gateway API Key')
  await page.goto('http://127.0.0.1:4188')
  await click('Profile', page.locator('.bottom'))
  await open()
  await field.fill('not-a-gateway-pass')
  await click('Test Connection')
  await modal.getByRole('alert').waitFor()
  assert.equal(tests, 0)
  await field.fill('wb_' + 'b'.repeat(100))
  await click('Show key')
  assert.equal(await field.getAttribute('type'), 'text')
  await click('Hide key')
  await click('Test Connection')
  await modal.getByText(/invalid or expired/).waitFor()
  assert(!(await modal.innerText()).includes(pass))
  await modal.getByLabel('AI Provider').selectOption('gemini')
  assert.equal(await field.inputValue(), '')
  await field.fill(pass)
  await click('Test Connection')
  await modal.getByText(/Text only/).waitFor()
  await modal.getByLabel('Model').selectOption('mock-vision')
  await click('Connect AI')
  await modal.getByText('Connected', { exact: true }).waitFor()
  assert(await modal.evaluate((el) => el.scrollWidth <= el.clientWidth))
  await click('Disconnect')
  await field.waitFor()
  assert.equal(await field.inputValue(), '')
  await modal.getByLabel('AI Provider').selectOption('openai')
  await field.fill(pass)
  await click('Test Connection')
  await click('Connect AI')
  await click('Close', modal)
  const storage =
    JSON.stringify(await page.context().storageState({ indexedDB: true })) +
    (await page.evaluate(() => JSON.stringify(sessionStorage)))
  assert(!storage.includes(pass))
  await page.reload()
  await click('Profile', page.locator('.bottom'))
  await open()
  await field.waitFor()
  assert.equal(await field.inputValue(), '')
  assert.equal(tests, 3)
  assert.deepEqual(errors, [])
  console.log(
    'PASS guest connection, invalid and cleared keys, provider and model switches, disconnect, reload, redaction and storage',
  )
} finally {
  await browser.close()
  await server.close()
}
