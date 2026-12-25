import { strict as assert } from 'node:assert'
import { test } from 'node:test'
import { createServer } from 'vite'
import { cloudEnabled, currentUser, migrateGuest, syncLibrary } from '../src/services/cloud'
import { syncBase, SyncConflict, reconcile } from '../src/services/syncMerge'
import type { Library, Question } from '../src/types'

const userId = '11111111-1111-4111-8111-111111111111'
const id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'
const updatedAt = '2025-03-04T00:00:00.000Z'
const image =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII='
const prefs = {
  contrast: true,
  mode: 'guided',
  inScope: true,
  exam: true,
  vocabulary: true,
  collapse: true,
} as const
const q: Question = {
  id,
  userId,
  createdAt: updatedAt,
  updatedAt,
  favorite: true,
  demo: false,
  title: 'Q',
  body: '4 + 9',
  course: {
    id: 'primary-math',
    system: 'primary',
    name: 'Math',
    nameEn: 'Math',
    grade: 'Grade 5',
    version: 'test',
  },
  options: [],
  originalLang: 'en',
  unit: '',
  topic: '',
  objective: '',
  type: '',
  difficulty: 2,
  vocabulary: [],
  diagram: '',
  uncertain: [],
  original: image,
  enhanced: '',
  primaryRole: 'question',
  photos: [],
  concepts: ['Addition'],
  status: 'Unreviewed',
  retries: [],
  source: '',
  myAnswer: '',
  myWork: '',
  answer: '13',
  answerSource: 'manual',
  prefs,
  mistake: '',
  note: '',
}
const local: Library = {
  profile: {
    avatar: '',
    prefs,
    ready: true,
    courses: [q.course],
    nickname: 'A',
    lang: 'en',
    active: 'all',
    theme: 'light',
  },
  profileUpdatedAt: updatedAt,
  questions: [q],
  deleted: {},
  draft: { ...q, title: 'secret draft' },
}

test('No services or account data in demo mode. Reject foreign accounts before any network request', async () => {
  await assert.rejects(syncLibrary(userId, { ...local, draft: { ...q, userId: 'guest' } }), /draft owner/)
  assert.equal(cloudEnabled, false)
  assert.equal(await currentUser(), null)
  await assert.rejects(syncLibrary(userId, local), /disabled/)
  await assert.rejects(syncLibrary(userId, { ...local, questions: [{ ...q, userId: 'guest' }] }), /owner/)
})

test('Explicit guest import is idempotent and excludes demos, drafts and tombstones', () => {
  const guestQ = { ...q, userId: 'guest' }
  const guest = { ...local, questions: [guestQ, { ...guestQ, id: 'demo', demo: true }] }
  const blank = { ...local, questions: [], draft: undefined }
  const imported = migrateGuest(userId, guest, blank)
  assert.deepEqual(imported.questions, [q])
  assert.equal(imported.draft, undefined)
  assert.deepEqual(migrateGuest(userId, guest, imported), imported)
  assert.equal(guest.questions[0].userId, 'guest')
  assert.equal(migrateGuest(userId, guest, { ...blank, deleted: { [id]: updatedAt } }).questions.length, 0)
  assert.throws(() => migrateGuest(userId, local, blank), /guest/)
  assert.equal(migrateGuest(userId, { ...guest, deleted: { [id]: updatedAt } }, blank).questions.length, 0)
  const guestProfile = { ...guest.profile, nickname: 'My guest name' }
  assert.equal(migrateGuest(userId, { ...guest, profile: guestProfile }, blank).profile.nickname, 'A')
  assert.equal(
    migrateGuest(
      userId,
      { ...guest, profile: guestProfile },
      { ...blank, profile: { ...blank.profile, ready: false } },
    ).profile.nickname,
    guestProfile.nickname,
  )
})

test('Real SDK with simulated HTTP: login, sync, private media, recovery from empty client, deletion', async (t) => {
  const vite = await createServer({
    configFile: false,
    envFile: false,
    appType: 'custom',
    server: { middlewareMode: true, hmr: false, watch: null },
    optimizeDeps: { noDiscovery: true },
    logLevel: 'error',
    define: {
      'import.meta.env.VITE_MODE': '"live"',
      'import.meta.env.VITE_SUPABASE_URL': '"https://mock.example.invalid"',
      'import.meta.env.VITE_SUPABASE_ANON_KEY': '"public-key"',
      'import.meta.env.VITE_AUTH_REDIRECT_URL': '"https://app.example.invalid/"',
    },
  })
  t.after(() => vite.close())
  const cloud = (await vite.ssrLoadModule('/src/services/cloud.ts')) as typeof import('../src/services/cloud')
  assert.equal(cloud.cloudEnabled, true)
  const authUser = { id: userId, email: 'a@example.invalid' }
  const session = {
    user: authUser,
    access_token: 'test-token',
    refresh_token: 'mock',
    token_type: 'bearer',
    expires_in: 3600,
  }
  let profile: object | null = null
  const rows = new Map<string, { id: string; media: Record<string, string>; deleted: boolean }>()
  const files = new Map<string, ArrayBuffer>()
  const garbage: string[] = []
  let uploads = 0
  let closed = false
  let offline = false
  let resent = false
  // The SDK sees a simulated network only. SQL and RLS are exercised separately.
  t.mock.method(globalThis, 'fetch', async (url: RequestInfo | URL, init?: RequestInit) => {
    const request = new Request(url, init)
    const { pathname: path, hostname, searchParams: params } = new URL(request.url)
    assert.equal(hostname, 'mock.example.invalid')
    const method = request.method
    const json = Response.json
    if (path === '/auth/v1/resend') {
      const input = await request.json()
      assert.equal(input.type, 'signup')
      assert.equal(input.email, authUser.email)
      assert.equal(params.get('redirect_to'), 'https://app.example.invalid/')
      resent = true
      return json({})
    }
    if (offline) throw new TypeError('Network unavailable')
    if (path === '/auth/v1/signup' || path === '/auth/v1/recover') {
      assert.equal(params.get('redirect_to'), 'https://app.example.invalid/')
      assert.equal((await request.json()).email, authUser.email)
      return json(path === '/auth/v1/signup' ? authUser : {})
    }
    if (path === '/auth/v1/token') return json(session)
    if (path === '/auth/v1/user') return json(authUser)
    if (path === '/auth/v1/logout') return new Response(null, { status: 204 })
    assert.equal(request.headers.get('Authorization'), 'Bearer test-token')
    if (path === '/rest/v1/profiles') {
      if (method === 'GET') return json(profile ? [profile] : [])
      profile = await request.json()
      return new Response(null, { status: 201 })
    }
    if (path === '/rest/v1/questions') {
      if (method === 'GET') {
        const after = (params.get('id') || '').slice(3)
        assert.equal(params.get('order'), 'id.asc')
        return json(
          [...rows.values()]
            .filter((row) => row.id > after)
            .sort((a, b) => a.id.localeCompare(b.id))
            .slice(0, 1),
        )
      }
      for (const entry of await request.json()) {
        const previous = rows.get(entry.id)?.media || {}
        for (const [field, file] of Object.entries(previous))
          if (file !== entry.media[field]) garbage.push(file)
        rows.set(entry.id, entry)
      }
      return new Response(null, { status: 201 })
    }
    if (path === '/rest/v1/question_images') {
      if (method === 'GET') return json(garbage.map((path) => ({ path })))
      if (method === 'DELETE') garbage.length = 0
      return new Response(null, { status: 201 })
    }
    if (path === '/storage/v1/object/list/whybook-images')
      return json([...files.keys()].map((key) => ({ name: key.split('/')[1] })))
    if (path.startsWith('/storage/v1/object/')) {
      const name = path.split('whybook-images/')[1]
      if (method === 'GET') return new Response(files.get(name))
      if (method === 'DELETE') {
        for (const key of (await request.json()).prefixes) files.delete(key)
        return json([])
      }
      assert.ok(name.startsWith(userId + '/'))
      uploads++
      files.set(name, await request.arrayBuffer())
      return json({ Key: name })
    }
    if (path === '/rest/v1/rpc/whybook_delete_account') {
      assert.deepEqual(await request.json(), { p_user_id: userId })
      closed = true
      return new Response(null, { status: 204 })
    }
    throw new Error('Unexpected path: ' + path)
  })

  assert.equal(await cloud.register(authUser.email, 'password'), null)
  await cloud.resendVerification(authUser.email)
  assert.equal(resent, true)
  await cloud.resetPassword(authUser.email)
  assert.equal((await cloud.signIn(authUser.email, 'password')).id, userId)
  await cloud.updatePassword('new-password')
  assert.equal(await cloud.accessToken(), 'test-token')
  await assert.rejects(
    cloud.syncLibrary(userId, {
      ...local,
      questions: [{ ...q, original: 'https://example.invalid/not-an-image' }],
    }),
    /image/,
  )
  const synced = await cloud.syncLibrary(userId, local)
  assert.deepEqual(synced, local)
  assert.equal(files.size, 1)
  assert.ok(!JSON.stringify([...rows.values()]).includes('data:image'))
  assert.ok(!JSON.stringify([...rows.values()]).includes('secret draft'))
  const restored = await cloud.syncLibrary(userId, { ...local, questions: [], draft: undefined })
  assert.deepEqual(restored.questions, [q])
  const [fileName, fileData] = [...files.entries()][0]
  files.set(fileName, fileData.slice(0, 32))
  await assert.rejects(cloud.syncLibrary(userId, { ...local, questions: [] }), /integrity/)
  files.set(fileName, fileData)
  const otherDevice = structuredClone(restored)
  const base = await syncBase(otherDevice)
  offline = true
  const queued = {
    ...otherDevice,
    questions: [{ ...q, favorite: false, updatedAt: '2025-03-05T09:00:00.000Z' }],
  }
  await assert.rejects(cloud.syncLibrary(userId, queued, { base }))
  assert.equal(queued.questions[0].favorite, false)
  offline = false
  const modified = { ...q, note: 'edit', updatedAt: '2025-03-05T10:00:00.000Z' }
  await cloud.syncLibrary(userId, { ...local, questions: [modified] })
  assert.equal(uploads, 1)
  assert.deepEqual((await cloud.syncLibrary(userId, local)).questions, [modified])
  const recovered = await cloud.syncLibrary(userId, queued, { base })
  assert.equal(recovered.questions[0].favorite, false)
  assert.equal(recovered.questions[0].note, 'edit')
  assert.equal(recovered.questions.length, 1)
  const revised: Question = {
    ...modified,
    updatedAt: '2025-03-06T00:00:00.000Z',
    course: { ...modified.course, system: 'china-primary', id: 'china-primary-math' },
    primaryRole: 'combined',
    enhanced: image,
    photos: [
      { role: 'working', original: image, enhanced: image },
      { role: 'answer', original: image, enhanced: image },
      { role: 'reference', original: image, enhanced: image },
      { role: 'question', original: image, enhanced: image },
    ],
    status: 'Corrected',
    pendingRecognition: true,
    teacherComments: 'Review regrouping.',
    prefs: { ...prefs, terminology: false, alternatives: true, prevention: false },
    solution: {
      analysis: '',
      concepts: '',
      approach: '',
      steps: [],
      final: '13',
      mistakes: '',
      summary: '',
      examAnswer: '',
      hints: [],
      vocabulary: [],
      alternatives: ['Count on.'],
      checklist: ['Recheck the sum.'],
    },
    myAnswer: '13',
    myWork: '4 + 6 + 3 = 13',
    submission: { myAnswer: '12', myWork: '4 + 9 = 12' },
    diagnosis: {
      version: 1,
      analysisStatus: 'mistake_identified',
      course: 'Math',
      topic: 'Addition',
      studentAnswer: '12',
      correctAnswer: '13',
      steps: [{ stepNumber: 1, content: '4 + 9 = 12', status: 'incorrect', feedback: 'The sum is 13.' }],
      firstIncorrectStep: 1,
      mistakeCategory: 'Calculation Error',
      mistakeTitle: 'Incorrect sum',
      evidence: '4 + 9 = 12',
      whyItHappened: 'The sum is one too small.',
      howToFix: 'Start at 9 and count up four times.',
      takeaway: 'Count each step.',
      keyConcepts: ['Addition'],
      needsClarification: false,
    },
    mistake: 'Calculation Error',
    categoryReview: 'accepted',
    outdated: true,
    retries: [
      {
        id: crypto.randomUUID(),
        createdAt: '2025-03-05T11:00:00.000Z',
        myWork: '9 + 4',
        myAnswer: '13',
        corrected: true,
      },
    ],
  }
  const extra = { apiKey: 'never-sync-this-value' }
  await cloud.syncLibrary(userId, {
    ...local,
    questions: [{ ...revised, ...extra }],
    profile: { ...local.profile, prefs: { ...revised.prefs, ...extra } },
    profileUpdatedAt: revised.updatedAt,
  })
  assert.ok(!JSON.stringify([profile, ...rows.values()]).includes('never-sync-this-value'))
  const preferences = (await cloud.syncLibrary(userId, { ...local, questions: [] })).profile.prefs
  assert.deepEqual(preferences, revised.prefs)
  assert.equal(files.size, 10)
  const remote = rows.get(id)!
  assert.equal(Object.keys(remote.media).length, 10)
  assert.ok(!JSON.stringify(remote).includes('data:image'))
  assert.deepEqual((await cloud.syncLibrary(userId, { ...local, questions: [] })).questions, [revised])
  const savedPath = remote.media.original0
  remote.media.original0 = savedPath.replace(userId, '22222222-2222-4222-8222-222222222222')
  await assert.rejects(cloud.syncLibrary(userId, { ...local, questions: [] }), /owner or path/)
  remote.media.original0 = savedPath
  const next: Question = {
    ...revised,
    photos: revised.photos.slice(0, 2),
    updatedAt: '2025-03-07T00:00:00.000Z',
  }
  await cloud.syncLibrary(userId, { ...local, questions: [next] })
  assert.equal(files.size, 6)
  assert.deepEqual((await cloud.syncLibrary(userId, { ...local, questions: [] })).questions, [next])
  const attempt = {
    ...next.retries[0],
    id: crypto.randomUUID(),
    myAnswer: '12',
    createdAt: updatedAt,
    corrected: false,
  }
  const stale = { ...q, note: 'old note', retries: [attempt] }
  const merged = { ...next, retries: [...next.retries, attempt] }
  const beforeMerge = uploads
  for (let i = 0; i < 2; i++) {
    assert.deepEqual((await cloud.syncLibrary(userId, { ...local, questions: [stale] })).questions, [merged])
    assert.equal(uploads, beforeMerge)
    assert.equal(files.size, 6)
  }
  const duplicated = {
    ...next,
    retries: [...next.retries, ...next.retries],
    updatedAt: '2025-03-08T00:00:00.000Z',
  }
  await assert.rejects(cloud.syncLibrary(userId, { ...local, questions: [duplicated] }), /Duplicate retry ID/)
  const tooMany = { ...duplicated, retries: [], photos: [...revised.photos, ...next.photos] }
  await assert.rejects(cloud.syncLibrary(userId, { ...local, questions: [tooMany] }), /photos/)
  await cloud.syncLibrary(userId, { ...local, questions: [], deleted: { [id]: updatedAt } })
  assert.equal(files.size, 0)
  assert.deepEqual((await cloud.syncLibrary(userId, local)).questions, [])
  // Exercise the delete-account path with live objects still in the bucket.
  const remaining = { ...next, id: crypto.randomUUID() }
  await cloud.syncLibrary(userId, { ...local, questions: [remaining] })
  assert.equal(files.size, 6)
  await assert.rejects(cloud.deleteAccount('other-user'), /Account changed/)
  assert.equal(files.size, 6)
  assert.equal(closed, false)
  await cloud.deleteAccount(userId)
  assert.equal(closed, true)
  assert.equal(files.size, 0)
  assert.equal(await cloud.currentUser(), null)
})

test('Concurrent notes require a current, explicit choice. Unrelated changes and retries survive.', async () => {
  const base = await syncBase(local)
  const left = { ...q, note: 'Device note', updatedAt: '2026-03-10T12:00:00Z', favorite: false }
  const right = {
    ...q,
    note: 'Cloud note',
    updatedAt: '2026-03-10T12:01:00Z',
    retries: [{ id: 'b', createdAt: updatedAt, myWork: '', myAnswer: '13', corrected: true }],
  }
  const first = () => reconcile(left, left.updatedAt, right.updatedAt, async () => right, { base })
  await assert.rejects(
    first(),
    (error: unknown) => error instanceof SyncConflict && error.groups.join() === 'note',
  )
  const choice = { local: left.updatedAt, remote: right.updatedAt, keep: 'cloud' as const }
  const options = { base, choices: { [q.id]: choice } }
  const result = await reconcile(left, left.updatedAt, right.updatedAt, async () => right, options)
  assert.equal(result.value.note, right.note)
  assert.deepEqual(result.value.retries, right.retries)
  assert.equal(result.value.favorite, false)
  assert.ok(Date.parse(result.at) > Date.parse(right.updatedAt))
  await assert.rejects(
    reconcile(left, left.updatedAt, '2026-03-11T12:00:00Z', async () => right, options),
    SyncConflict,
  )
  const mine = await reconcile(left, left.updatedAt, right.updatedAt, async () => right, {
    base,
    choices: { [q.id]: { ...choice, keep: 'local' } },
  })
  assert.equal(mine.value.note, left.note)
  const preferences = await reconcile(
    { ...local.profile, nickname: 'New name' },
    left.updatedAt,
    right.updatedAt,
    async () => ({ ...local.profile, theme: 'dark' }),
    { base },
  )
  assert.equal(preferences.value.theme, 'dark')
  assert.equal(preferences.value.nickname, 'New name')
})
