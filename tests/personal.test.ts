import { test, type TestContext } from 'node:test'
import assert from 'node:assert/strict'
import { randomBytes } from 'node:crypto'
import { once } from 'node:events'
import { createServer } from 'node:http'
import { createPersonalApp } from '../server/personalApp'
import { issueToken, readPersonalConfig } from '../server/personalKeys'
import type { Transport } from '../server/personalProviders'
import { samples } from '../src/curricula'
import { problemData } from '../src/services/ai'

const origin = 'http://localhost:5173'
const defaults = { PERSONAL_ORIGINS: origin, PERSONAL_SEAL_KEY: randomBytes(32).toString('hex') }
const config = readPersonalConfig(defaults)
const privateConfig = readPersonalConfig({ ...defaults, PERSONAL_PRIVATE_ADULT_PROFESSIONAL_GEMINI: 'true' })
const key = 'sk-disabled-mock-entry'
const second = 'sk-other-mock-entry'
const googleKey = 'disabled-google-fixture'
const token = issueToken(config, 'openai', key)
const gemini = issueToken(privateConfig, 'gemini', googleKey)
const model = 'gpt-5.4-mini'
const googleModel = 'gemini-3.5-flash-lite'
const testBody = { provider: 'openai' }
const openList = { data: [{ id: model }, { id: 'unreviewed-model' }] }
const question = samples('test-user').find((q) => q.course.id === 'high-math')!
const input = problemData(question)
const task = { ...testBody, model, input }
const png =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAusB9Wl2bDkAAAAASUVORK5CYII='
const vision = {
  image: png,
  primaryRole: 'question',
  photos: [{ image: png, role: 'working' }],
  courses: [input.course],
}
const { course, ...fields } = input
const { prefs, photos, image, primaryRole, ...text } = fields
const scan = {
  ...text,
  courseIds: [course.id],
  suggestedCourse: course.name,
  suggestedCurriculum: course.system,
  suggestedGrade: course.grade,
}
const reply = (data: unknown) =>
  Response.json({ choices: [{ finish_reason: 'stop', message: { content: JSON.stringify(data) } }] })

async function listen(t: TestContext, send: Transport, c = config, timeoutMs = 1200) {
  const server = createServer(createPersonalApp(c, { send, timeoutMs }))
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  t.after(() => {
    server.close()
    server.closeAllConnections()
  })
  const address = server.address()
  assert(address && typeof address === 'object')
  const url = 'http://127.0.0.1:' + address.port + '/api/personal/'
  return {
    url,
    post: (
      action: string,
      body: unknown = testBody,
      credential = token,
      from = origin,
      signal?: AbortSignal,
    ) =>
      fetch(url + action, {
        method: 'POST',
        body: JSON.stringify(body),
        signal,
        headers: {
          ...(from ? { origin: from } : {}),
          authorization: 'Bearer ' + credential,
          'Content-Type': 'application/json',
        },
      }),
  }
}

test('sealed personal tokens require the correct deployment, provider, origin and lifetime', async (t) => {
  assert.throws(() => readPersonalConfig({ ...defaults, PERSONAL_ORIGINS: '*' }))
  assert.throws(() => readPersonalConfig({ ...defaults, PERSONAL_ORIGINS: 'http://insecure.example' }))
  assert.throws(() =>
    readPersonalConfig({
      ...defaults,
      PERSONAL_ORIGINS: 'https://ericxmlin.github.io',
      PERSONAL_PRIVATE_ADULT_PROFESSIONAL_GEMINI: 'true',
    }),
  )
  assert.throws(() => issueToken(config, 'gemini', googleKey))
  assert.throws(() => issueToken(privateConfig, 'gemini', key))
  assert(!token.includes(key))
  let network = 0
  const { post, url } = await listen(t, async () => {
    network++
    return Response.json(openList)
  })
  const res = await fetch(url + 'providers')
  assert.equal(res.headers.get('cache-control'), 'no-store')
  assert.deepEqual((await res.json()).providers, [{ id: 'openai', name: 'OpenAI' }])
  for (const secret of [
    key,
    token + 'a',
    issueToken(config, 'openai', key, Date.now() - 3600001),
    issueToken({ ...config, key: randomBytes(32) }, 'openai', second),
  ]) {
    assert.deepEqual(await (await post('test', testBody, secret)).json(), { error: 'invalid_key' })
  }
  for (const from of ['', 'null', 'https://denied.example'])
    assert.equal((await post('test', testBody, token, from)).status, 403)
  assert.equal((await post('test', { provider: 'gemini' }, token)).status, 401)
  assert.equal((await post('test', { provider: 'gemini' }, gemini)).status, 503)
  assert.equal((await post('test', { provider: 'unknown' })).status, 400)
  assert.equal((await post('test', { ...testBody, url: 'https://denied.example' })).status, 400)
  assert.equal((await post('test', { ...testBody, extra: 'x'.repeat(1200) })).status, 413)
  assert.equal((await post('solve', { ...task, input: { ...input, note: 'not permitted' } })).status, 400)
  assert.equal(network, 0)
})

test('guest model discovery, OCR, solution and diagnosis use only the owner key and reviewed OpenAI models', async (t) => {
  const calls: { url: string; init: RequestInit }[] = []
  const { post } = await listen(t, async (url, init) => {
    calls.push({ url, init })
    if (init.method === 'GET') return Response.json(openList)
    const action = JSON.parse(String(init.body)).response_format.json_schema.name
    return reply(
      action === 'whybook_recognize'
        ? scan
        : action === 'whybook_solve'
          ? question.solution
          : { diagnosis: question.diagnosis, solution: question.solution },
    )
  })
  const result = await post('test')
  assert.equal(result.headers.get('access-control-allow-origin'), origin)
  assert.deepEqual((await result.json()).models, [
    { id: model, text: true, image: true, structured: true, reasoning: true },
  ])
  assert.deepEqual(await (await post('solve', { ...task, model: 'unreviewed-model' })).json(), {
    error: 'model',
  })
  assert.deepEqual(await (await post('solve', { ...task, model: 'gpt-6-luna' })).json(), { error: 'model' })
  assert.equal((await (await post('recognize', { ...task, input: vision })).json()).body, question.body)
  assert.equal((await (await post('solve', task)).json()).final, question.solution!.final)
  assert.equal((await (await post('diagnose', task)).json()).diagnosis.firstIncorrectStep, 3)
  for (const { url, init } of calls) {
    assert.equal(url, 'https://api.openai.com/v1/' + (init.method === 'GET' ? 'models' : 'chat/completions'))
    assert.equal(init.redirect, 'error')
    assert.equal(new Headers(init.headers).get('Authorization'), 'Bearer ' + key)
    assert(!String(init.body).includes(key))
    assert(!String(init.body).includes(token))
  }
  const generations = calls.filter((c) => c.init.method === 'POST')
  assert.equal(generations.length, 3)
  const payload = JSON.parse(String(generations[0].init.body))
  assert.equal(payload.store, false)
  assert.equal(payload.messages[1].content[4].image_url.url, png)
  assert.equal(payload.response_format.json_schema.strict, true)
})

test('adult professional Gemini is opt-in and uses inline images and header authentication', async (t) => {
  const calls: { url: string; init: RequestInit }[] = []
  const { post } = await listen(
    t,
    async (url, init) => {
      calls.push({ url, init })
      return init.method === 'GET'
        ? Response.json({
            models: [
              { name: 'models/' + googleModel, supportedGenerationMethods: ['generateContent'] },
              { name: 'models/gemini-3.6-flash', supportedGenerationMethods: ['embedContent'] },
            ],
          })
        : Response.json({
            candidates: [
              {
                finishReason: 'STOP',
                content: { parts: [{ text: 'hidden', thought: true }, { text: JSON.stringify(scan) }] },
              },
            ],
          })
    },
    privateConfig,
  )
  const id = { provider: 'gemini' }
  const models = (await (await post('test', id, gemini)).json()).models
  assert.deepEqual(
    models.map((m: { id: string }) => m.id),
    [googleModel],
  )
  const result = await post('recognize', { ...id, model: googleModel, input: vision }, gemini)
  assert.equal((await result.json()).body, scan.body)
  assert.equal(calls.length, 3)
  for (const { url, init } of calls) {
    assert.equal(new URL(url).origin, 'https://generativelanguage.googleapis.com')
    assert(!url.includes(googleKey))
    assert.equal(new Headers(init.headers).get('x-goog-api-key'), googleKey)
    assert.equal(init.redirect, 'error')
  }
  const payload = JSON.parse(String(calls[2].init.body))
  assert.equal(payload.generationConfig.responseMimeType, 'application/json')
  assert(payload.generationConfig.responseJsonSchema.properties.body)
  assert.deepEqual(payload.contents[0].parts[2].inlineData, {
    mimeType: 'image/png',
    data: png.split(',')[1],
  })
})

test('text-only mode allows typed questions and rejects all images before forwarding', async (t) => {
  let calls = 0
  const { post } = await listen(
    t,
    async (_url, init) => {
      calls++
      return init.method === 'GET' ? Response.json(openList) : reply(question.solution)
    },
    { ...config, textOnly: true },
  )
  assert.equal((await (await post('test')).json()).models[0].image, false)
  assert.equal((await post('solve', task)).status, 200)
  for (const attempt of [
    { ...input, image: png },
    { ...input, photos: vision.photos },
  ]) {
    assert.deepEqual(await (await post('diagnose', { ...task, input: attempt })).json(), {
      error: 'unsupported_image',
    })
  }
  assert.equal((await post('recognize', { ...task, input: vision })).status, 422)
  assert.equal(calls, 3)
})

test('upstream errors are sanitized, malformed results rejected, and no key fallback or retries occur', async (t) => {
  const failures: [number, string, string][] = [
    [401, 'invalid', 'invalid_key'],
    [429, 'insufficient_quota', 'quota'],
    [429, 'rate_limit', 'rate'],
    [503, 'oops', 'unavailable'],
    [400, 'API_KEY_INVALID', 'invalid_key'],
    [504, 'timeout', 'timeout'],
    [404, 'not found', 'model'],
  ]
  let calls = 0
  const { post } = await listen(t, async (_url, init) => {
    const failure = failures[calls++]
    if (!failure) return init.method === 'GET' ? Response.json(openList) : reply({ unexpected: key })
    return Response.json({ error: failure[1], debug: key + token }, { status: failure[0] })
  })
  for (const [, , expected] of failures) {
    const res = await post('test')
    assert.deepEqual(await res.json(), { error: expected })
  }
  assert.deepEqual(await (await post('solve', task)).json(), { error: 'format' })
  assert.equal(calls, failures.length + 2)
})

test('concurrency and rate limits are isolated by credential and upstream calls see cancellation', async (t) => {
  const other = issueToken(config, 'openai', second)
  const arrived = Promise.withResolvers<void>()
  const cancelled = Promise.withResolvers<void>()
  const { post } = await listen(
    t,
    async (_url, init) => {
      if (new Headers(init.headers).get('Authorization') === 'Bearer ' + second)
        return Response.json(openList)
      arrived.resolve()
      return new Promise((_resolve, reject) => {
        init.signal?.addEventListener('abort', () => {
          cancelled.resolve()
          reject(new Error(key))
        })
      })
    },
    config,
    300,
  )
  const controller = new AbortController()
  const first = post('test', testBody, token, origin, controller.signal)
  await arrived.promise
  assert.equal((await post('test')).status, 409)
  assert.equal((await post('test', testBody, other)).status, 200)
  controller.abort()
  await assert.rejects(first)
  await cancelled.promise
  assert.deepEqual(await (await post('test')).json(), { error: 'timeout' })
  for (let i = 1; i < 12; i++) assert.equal((await post('test', testBody, other)).status, 200)
  assert.equal((await post('test', testBody, other)).status, 429)
})

test('confirmed teacher comments remain separate and preferences control provider guidance and output', async (t) => {
  const teacherComments = 'Check the interval.'
  const proposed = {
    ...question.solution!,
    alternatives: ['Use the derivative.'],
    checklist: ['Check the endpoints.'],
  }
  const messages: string[] = []
  const { post } = await listen(t, async (_url, init) => {
    if (init.method === 'GET') return Response.json(openList)
    const { response_format, messages: pair } = JSON.parse(String(init.body))
    const schema = response_format.json_schema.schema
    messages.push(pair[0].content)
    if (response_format.json_schema.name === 'whybook_recognize') {
      assert(schema.required.includes('teacherComments'))
      return reply({ ...scan, teacherComments })
    }
    assert(schema.required.includes('alternatives') && schema.required.includes('checklist'))
    assert.equal(JSON.parse(pair[1].content[0].text).teacherComments, teacherComments)
    return reply(proposed)
  })
  const result = await (await post('recognize', { ...task, input: vision })).json()
  assert.equal(result.teacherComments, teacherComments)
  assert.equal(result.myWork, input.myWork)
  const checked = async (enabled: boolean) =>
    (
      await post('solve', {
        ...task,
        input: {
          ...input,
          teacherComments,
          prefs: { ...prefs, terminology: enabled, alternatives: enabled, prevention: enabled },
        },
      })
    ).json()
  const on = await checked(true)
  assert.deepEqual(on.alternatives, proposed.alternatives)
  assert.deepEqual(on.checklist, proposed.checklist)
  const off = await checked(false)
  assert.deepEqual(off.alternatives, [])
  assert.deepEqual(off.checklist, [])
  assert.match(messages[0], /teacherComments/)
  assert.match(messages[1], /course-specific terminology/)
  assert.match(messages[2], /ordinary language/)
  assert(messages.every((message) => !message.includes(teacherComments)))
})

test('personal diagnosis flags ambiguous teacher feedback and treats missing work as a request for a general solution', async (t) => {
  const actions: string[] = []
  const { post } = await listen(t, async (_url, init) => {
    if (init.method === 'GET') return Response.json(openList)
    actions.push(JSON.parse(String(init.body)).response_format.json_schema.name)
    return reply(question.solution)
  })
  const diagnose = async (changes: object) =>
    (await post('diagnose', { ...task, input: { ...input, ...changes } })).json()
  const uncertain = await diagnose({ teacherComments: 'Refer to example [?].' })
  assert.equal(uncertain.diagnosis.analysisStatus, 'recognition_uncertain')
  assert.equal(uncertain.diagnosis.firstIncorrectStep, null)
  const general = await diagnose({ myWork: '', myAnswer: '', teacherComments: 'Check the interval.' })
  assert.equal(general.diagnosis.analysisStatus, 'insufficient_evidence')
  assert.equal(general.solution.final, question.solution!.final)
  assert.deepEqual(actions, ['whybook_solve'])
})
