import { test, type TestContext } from 'node:test'
import assert from 'node:assert/strict'
import { once } from 'node:events'
import { createServer, type RequestListener } from 'node:http'
import { checkAnalysis } from '../server/analysis'
import { checkRecognition, createApp } from '../server/app'
import { services, readConfig, type Services } from '../server/providers'
import { solveInput, validImage } from '../server/schemas'
import { solutionTask } from '../server/prompts'
import { approvePhotos, problemData } from '../src/services/ai'
import { catalog, samples } from '../src/curricula'
import type { ScanResult } from '../src/types'

const png =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAusB9Wl2bDkAAAAASUVORK5CYII='
const accountId = '7805a359-0349-41ce-a645-4194986cf878'
const fixtures = samples(accountId)
const q = fixtures.find((q) => q.course.id === 'ap-chemistry')!
const math = fixtures.find((q) => q.course.id === 'high-math')!
const correct = fixtures.find((q) => q.diagnosis?.analysisStatus === 'correct')!
const analysis = { diagnosis: math.diagnosis!, solution: math.solution! }
const solution = q.solution!
const scan: ScanResult = {
  suggestedCourse: q.course.name,
  suggestedCurriculum: 'AP',
  suggestedGrade: q.course.grade,
  concepts: q.concepts,
  myAnswer: q.myAnswer,
  myWork: q.myWork,
  answer: '',
  title: q.title,
  body: q.body,
  unit: 'Unit 7: Equilibrium',
  topic: 'Topic 7.4: Equilibrium',
  originalLang: 'en',
  type: 'FRQ',
  courseIds: ['ap-chemistry', 'bogus', 'ap-chemistry'],
  difficulty: 3,
  objective: 'Explain equilibrium',
  options: [],
  diagram: '',
  uncertain: [],
  vocabulary: [],
}
const input = {
  courses: [q.course],
  image: png,
  primaryRole: 'question' as const,
  photos: [{ role: 'working' as const, image: png }],
}
const origin = 'https://whybook.example'

async function listen(t: TestContext, handler: RequestListener) {
  const server = createServer(handler)
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  t.after(() => {
    server.close()
    server.closeAllConnections()
  })
  const address = server.address()
  assert(address && typeof address === 'object')
  return 'http://127.0.0.1:' + address.port
}

function post(url: string, body: unknown, auth = 'Bearer session', from = origin) {
  return fetch(url, {
    method: 'POST',
    headers: { origin: from, 'Content-Type': 'application/json', Authorization: auth },
    body: JSON.stringify(body),
  })
}

test('allowlist excludes unredacted originals, identity, old submissions and personal notes', () => {
  const problem = problemData(
    approvePhotos({
      ...q,
      original: 'sensitive',
      enhanced: png,
      note: 'sensitive',
      photos: [{ role: 'reference', original: 'sensitive', enhanced: png }],
      submission: { myWork: 'sensitive', myAnswer: 'sensitive' },
      myWork: 'confirmed work',
      myAnswer: 'confirmed answer',
      answer: 'sensitive',
      source: 'sensitive',
    }),
  )
  const payload = JSON.stringify(problem)
  assert(!payload.includes('sensitive'))
  assert(!payload.includes(accountId))
  assert(!payload.includes('collapse'))
  assert.equal(problem.image, png)
  assert.equal(problem.myWork, 'confirmed work')
  assert.equal(problem.myAnswer, 'confirmed answer')
  assert.equal(problemData({ ...q, answer: 'reference', answerSource: 'manual' }).answer, 'reference')
  assert.deepEqual(problem.photos, [{ role: 'reference', image: png }])
  assert(solveInput.safeParse(problem).success)
  assert(!solveInput.safeParse({ ...problem, note: 'do not transmit' }).success)
})

test('strict input rejects invalid signatures, external URLs and oversize images', () => {
  assert(validImage(png))
  assert(!validImage('https://images.example/scan.png'))
  assert(!validImage('data:image/svg+xml;base64,PHN2Zz4='))
  assert(!validImage(png.replace('png', 'jpeg')))
  assert(!validImage(png + 'A'.repeat(12 * 1024 * 1024)))
  assert(!solveInput.safeParse({ ...problemData(q), body: ' ', image: '' }).success)
})

test('classification stays within selected courses, rejects unsuitable AP labels and preserves text', () => {
  const result = checkRecognition({ ...scan, type: 'DBQ' }, input)
  assert.deepEqual(result.courseIds, ['ap-chemistry'])
  assert.equal(result.type, '')
  assert.equal(result.unit, 'Equilibrium')
  assert.equal(result.topic, 'Equilibrium')
  assert.equal(result.body, q.body)
  assert.deepEqual(checkRecognition(scan, { ...input, courses: [] }).courseIds, [])
  assert.throws(() => checkRecognition({ ...scan, difficulty: 7 }, input))
  assert.throws(() => checkRecognition({ ...scan, body: ' ', myWork: '', myAnswer: '' }, input))
  assert.equal(checkRecognition({ ...scan, myWork: 'x=[?]' }, input).uncertain.length, 1)
  assert.equal(checkRecognition({ ...scan, body: '¿Cuánto vale x?' }, input).body, '¿Cuánto vale x?')
})

test('dynamic teaching policies use system, topic, course, mode and English-only guidance', () => {
  function task(system: 'primary' | 'high' | 'ap', id: string) {
    const course = catalog(system).find((c) => c.id === id)!
    return solutionTask({ ...problemData(q), course, body: 'Never embed this string in the system message.' })
  }
  const chemistry = task('ap', 'ap-chemistry')
  assert.match(chemistry.system, /each subpart/)
  assert.match(chemistry.system, /significant figures/)
  assert.match(chemistry.system, /exam-style/)
  assert(chemistry.data.includes('Never embed') && !chemistry.system.includes('Never embed'))
  assert.match(task('primary', 'primary-math').system, /arithmetic/)
  assert.match(task('high', 'high-physics').system, /forces/)
  assert.match(task('ap', 'ap-physics-1').system, /Do not use calculus/)
  assert.match(task('ap', 'ap-physics-c-mechanics').system, /permits calculus/)
  assert.match(task('ap', 'ap-calculus-bc').system, /series methods/)
  assert.match(task('ap', 'ap-calculus-ab').system, /Fundamental Theorem/)
  assert.match(task('ap', 'ap-biology').system, /controls/)
  assert.match(task('ap', 'ap-statistics').system, /sampling/)
  const problem = problemData(q)
  const guided = solutionTask({ ...problem, prefs: { ...problem.prefs, mode: 'guided' } })
  assert.match(guided.system, /incremental hints/)
  assert.match(guided.system, /American English/)
})

test('analysis v1 enforces evidence, step alignment and valid alternative solutions', () => {
  const input = problemData(math)
  const result = checkAnalysis(analysis, input)
  assert.equal(result.diagnosis.firstIncorrectStep, 3)
  assert.equal(result.diagnosis.mistakeCategory, 'Missing Condition')
  const valid = checkAnalysis(
    { diagnosis: correct.diagnosis, solution: correct.solution },
    problemData(correct),
  )
  assert.equal(valid.diagnosis.analysisStatus, 'correct')
  assert.equal(valid.diagnosis.firstIncorrectStep, null)
  for (const invalid of [
    { version: 2 },
    { firstIncorrectStep: 1 },
    { analysisStatus: 'correct' },
    { mistakeCategory: null },
    { steps: analysis.diagnosis.steps.slice(1) },
    { steps: analysis.diagnosis.steps.map((s) => ({ ...s, content: 'invented' })) },
  ])
    assert.throws(() =>
      checkAnalysis({ ...analysis, diagnosis: { ...analysis.diagnosis, ...invalid } }, input),
    )
  assert.throws(() => checkAnalysis(analysis, { ...input, myWork: '' }))
  const possible = checkAnalysis(
    {
      ...analysis,
      diagnosis: {
        ...analysis.diagnosis,
        analysisStatus: 'possible_mistake',
        steps: [],
        firstIncorrectStep: null,
        whyItHappened: 'You may have used the unrestricted minimum.',
      },
    },
    { ...input, myWork: '' },
  )
  assert.equal(possible.diagnosis.mistakeCategory, null)
  assert.equal(possible.diagnosis.needsClarification, true)
})

test('uncertain recognition bypasses inference and absent evidence routes to general solution only', async (t) => {
  const actions: string[] = []
  const api: Services = {
    authenticate: async () => accountId,
    log: async () => {},
    async generate(task) {
      actions.push(task.action)
      return solution
    },
  }
  const url = (await listen(t, createApp(api, { origins: [origin] }))) + '/api/diagnose'
  const unclear = await post(url, { ...problemData(q), myWork: 'x=[?]' })
  assert.equal((await unclear.json()).diagnosis.analysisStatus, 'recognition_uncertain')
  assert.equal(actions.length, 0)
  const missing = await post(url, { ...problemData(q), myAnswer: '', myWork: '' })
  const answer = await missing.json()
  assert.equal(answer.diagnosis.analysisStatus, 'insufficient_evidence')
  assert.deepEqual(answer.diagnosis.steps, [])
  assert.equal(answer.solution.final, solution.final)
  assert.deepEqual(actions, ['solve'])
})

test('local HTTP contract through Express, mocked Supabase and compatible vision endpoint', async (t) => {
  const records: Array<{ path: string; auth: string | undefined; body: any }> = []
  const upstream = await listen(t, async (req, res) => {
    const chunks = []
    for await (const chunk of req) chunks.push(chunk)
    const body = chunks.length ? JSON.parse(Buffer.concat(chunks).toString()) : null
    records.push({ path: req.url!, auth: req.headers.authorization, body })
    res.setHeader('Content-Type', 'application/json')
    if (req.url === '/auth/v1/user') {
      if (req.headers.authorization === 'Bearer invalid') res.statusCode = 401
      res.end(JSON.stringify({ id: accountId, is_anonymous: req.headers.authorization === 'Bearer guest' }))
    } else if (req.url === '/rest/v1/ai_requests') res.writeHead(201).end()
    else if (req.url === '/v1/chat/completions') {
      const name = body.response_format.json_schema.name
      const generated = name === 'whybook_solve' ? solution : name === 'whybook_diagnose' ? analysis : scan
      res.end(
        JSON.stringify({
          choices: [{ finish_reason: 'stop', message: { content: JSON.stringify(generated) } }],
        }),
      )
    } else res.writeHead(404).end()
  })
  const config = readConfig({
    AI_ALLOWED_ORIGINS: origin,
    SUPABASE_URL: upstream,
    SUPABASE_ANON_KEY: 'anon-key',
    AI_BASE_URL: upstream + '/v1',
    AI_API_KEY: 'model-key',
  })
  assert.throws(() => readConfig({ AI_ALLOWED_ORIGINS: '*', AI_BASE_URL: 'http://invalid.example' }))
  const api = services(config)
  const logs: Promise<void>[] = []
  const app = createApp(
    {
      ...api,
      log: (...args) => {
        const written = api.log(...args)
        logs.push(written)
        return written
      },
    },
    { origins: [origin] },
  )
  const base = await listen(t, app)
  const recognize = base + '/api/recognize'
  assert.equal((await fetch(base + '/health')).status, 200)
  assert.equal((await post(recognize, input, 'Bearer session', 'https://untrusted.example')).status, 403)
  for (const auth of ['', 'Bearer invalid', 'Bearer guest']) {
    assert.equal((await post(recognize, input, auth)).status, 401)
  }
  assert.equal((await post(recognize, { ...input, image: 'https://images.example/a' })).status, 400)
  const response = await post(recognize, input)
  assert.equal(response.status, 200)
  assert.equal(response.headers.get('Cache-Control'), 'no-store')
  assert.equal(response.headers.get('Access-Control-Allow-Origin'), origin)
  assert.deepEqual((await response.json()).courseIds, ['ap-chemistry'])
  const answer = await post(base + '/api/solve', problemData(q))
  assert.equal(answer.status, 200)
  assert.equal((await answer.json()).final, solution.final)
  const diagnosis = await post(base + '/api/diagnose', problemData(math))
  assert.equal(diagnosis.status, 200)
  assert.equal((await diagnosis.json()).diagnosis.firstIncorrectStep, 3)
  await Promise.all(logs)
  const calls = records.filter((r) => r.path === '/v1/chat/completions')
  assert.equal(calls.length, 3)
  for (const call of calls) {
    assert.equal(call.auth, 'Bearer model-key')
    assert.equal(call.body.store, false)
    assert.equal(call.body.response_format.json_schema.strict, true)
    assert.equal(call.body.response_format.json_schema.schema.additionalProperties, false)
    assert(!JSON.stringify(call.body).includes(accountId))
  }
  assert.equal(calls[0].body.messages[1].content[2].image_url.url, png)
  assert.match(calls[0].body.messages[1].content[3].text, /working/)
  assert.equal(calls[0].body.messages[1].content[4].image_url.url, png)
  assert.match(calls[2].body.messages[0].content, /earliest incorrect/)
  assert.equal(calls[1].body.messages[1].content.length, 1)
  const telemetry = records.filter((r) => r.path === '/rest/v1/ai_requests')
  assert.equal(telemetry.length, 3)
  for (const log of telemetry) {
    assert.equal(log.auth, 'Bearer session')
    assert.deepEqual(Object.keys(log.body).sort(), ['action', 'status', 'user_id'])
    assert.equal(log.body.status, 'success')
    assert.equal(log.body.user_id, accountId)
  }
})

test('server aborts stalled provider, rejects incomplete JSON, suppresses secrets and rate-limits by account', async (t) => {
  let calls = 0
  const api: Services = {
    authenticate: async () => accountId,
    log: async () => {},
    async generate(_task, signal) {
      calls++
      if (calls === 1)
        return new Promise((_resolve, reject) =>
          signal.addEventListener('abort', () => reject(new Error('secret'))),
        )
      if (calls === 2) return { body: 'missing other fields' }
      if (calls === 3) throw new Error('secret')
      return scan
    },
  }
  const url = (await listen(t, createApp(api, { origins: [origin], timeoutMs: 50 }))) + '/api/recognize'
  for (const expected of [504, 502, 503]) {
    const response = await post(url, input)
    assert.equal(response.status, expected)
    assert(!(await response.text()).includes('secret'))
  }
  for (let i = 3; i < 12; i++) assert.equal((await post(url, input)).status, 200)
  assert.equal((await post(url, input)).status, 429)
  assert.equal(calls, 12)
})

test('a simultaneous duplicate from the same user is blocked before reaching the provider', async (t) => {
  let notifyArrival!: () => void, notifyFinish!: () => void
  const arrived = new Promise<void>((resolve) => {
    notifyArrival = resolve
  })
  const finish = new Promise<void>((resolve) => {
    notifyFinish = resolve
  })
  const api: Services = {
    authenticate: async () => accountId,
    log: async () => {},
    async generate() {
      notifyArrival()
      await finish
      return scan
    },
  }
  const url = (await listen(t, createApp(api, { origins: [origin] }))) + '/api/recognize'
  const first = post(url, input)
  await arrived
  try {
    assert.equal((await post(url, input)).status, 409)
  } finally {
    notifyFinish()
  }
  assert.equal((await first).status, 200)
})

test('an explicit transient service error receives just one retry', async (t) => {
  let requests = 0
  const upstream = await listen(t, (_req, res) => {
    requests++
    res.writeHead(503).end()
  })
  const config = readConfig({
    AI_ALLOWED_ORIGINS: origin,
    SUPABASE_URL: upstream,
    SUPABASE_ANON_KEY: 'anon-key',
    AI_BASE_URL: upstream + '/v1',
    AI_API_KEY: 'model-key',
  })
  await assert.rejects(services(config).generate(solutionTask(problemData(q)), AbortSignal.timeout(5000)))
  assert.equal(requests, 2)
})
