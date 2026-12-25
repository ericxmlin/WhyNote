import { createClient, type AuthChangeEvent, type SupabaseClient, type User } from '@supabase/supabase-js'
import { z } from 'zod'
import { corrections, mistakes, type Library, type Profile, type Question } from '../types'
import { imageDimensions } from './image'
import { reconcile, type SyncOptions } from './syncMerge'

const endpoint = import.meta.env?.VITE_SUPABASE_URL?.trim() ?? ''
const key = import.meta.env?.VITE_SUPABASE_ANON_KEY?.trim() ?? ''
const bucket = 'whybook-images'

function secureHost(value: string) {
  try {
    const u = new URL(value)
    return (
      !u.username &&
      !u.password &&
      !u.search &&
      !u.hash &&
      (u.protocol === 'https:' ||
        (u.protocol === 'http:' && ['localhost', '127.0.0.1', '[::1]'].includes(u.hostname)))
    )
  } catch {
    return false
  }
}

export const cloudEnabled = import.meta.env?.VITE_MODE === 'live' && secureHost(endpoint) && !!key

const timedFetch: typeof fetch = async (input, options) => {
  const ctl = new AbortController()
  const stop = () => ctl.abort()
  const timer = setTimeout(stop, 45_000)
  if (options?.signal?.aborted) stop()
  options?.signal?.addEventListener('abort', stop, { once: true })
  try {
    return await fetch(input, { ...options, signal: ctl.signal, cache: 'no-store' })
  } finally {
    clearTimeout(timer)
    options?.signal?.removeEventListener('abort', stop)
  }
}

let instance: SupabaseClient | undefined
function client() {
  if (!cloudEnabled) throw new Error('Cloud services are disabled')
  return (instance ??= createClient(endpoint, key, {
    auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true },
    global: { fetch: timedFetch },
  }))
}

function checked<T extends { data: unknown; error: unknown }>(result: T): T['data'] {
  if (result.error) throw result.error
  return result.data
}

function redirectUrl() {
  const address =
    import.meta.env?.VITE_AUTH_REDIRECT_URL?.trim() || window.location.origin + window.location.pathname
  // A native build may use the HTTPS Site URL configured in Supabase Auth.
  return secureHost(address) && !address.startsWith('https://localhost/') ? address : undefined
}

export async function accessToken(): Promise<string | null> {
  return cloudEnabled ? (checked(await client().auth.getSession()).session?.access_token ?? null) : null
}

export async function currentUser(): Promise<User | null> {
  return cloudEnabled ? (checked(await client().auth.getSession()).session?.user ?? null) : null
}

export function onAuth(callback: (user: User | null, event: AuthChangeEvent) => void) {
  if (!cloudEnabled) return () => {}
  const { data } = client().auth.onAuthStateChange((event, session) => callback(session?.user ?? null, event))
  return () => data.subscription.unsubscribe()
}

export async function signIn(email: string, password: string): Promise<User> {
  const result = await client().auth.signInWithPassword({ email: email.trim(), password })
  if (result.error) throw result.error
  return result.data.user
}

export async function register(email: string, password: string): Promise<User | null> {
  const { session } = checked(
    await client().auth.signUp({
      email: email.trim(),
      password,
      options: { emailRedirectTo: redirectUrl() },
    }),
  )
  return session?.user ?? null
}

export async function resendVerification(email: string) {
  checked(
    await client().auth.resend({
      type: 'signup',
      email: email.trim(),
      options: { emailRedirectTo: redirectUrl() },
    }),
  )
}

export async function resetPassword(email: string) {
  checked(await client().auth.resetPasswordForEmail(email.trim(), { redirectTo: redirectUrl() }))
}

export async function updatePassword(password: string) {
  checked(await client().auth.updateUser({ password }))
}

export async function signOut() {
  if (!cloudEnabled) return
  const { error } = await client().auth.signOut({ scope: 'local' })
  if (error) throw error
}

const idSchema = z.string().regex(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/)
const time = z.string().refine((value) => Number.isFinite(Date.parse(value)))
const text = z.string()
const strings = z.array(text)
const system = z.enum([
  'primary',
  'middle',
  'high',
  'ap',
  'custom',
  'china-primary',
  'china-middle',
  'china-high',
])
const prefs = z.object({
  contrast: z.boolean(),
  mode: z.enum(['quick', 'detailed', 'guided']),
  inScope: z.boolean(),
  exam: z.boolean(),
  vocabulary: z.boolean(),
  collapse: z.boolean(),
  terminology: z.boolean().optional(),
  alternatives: z.boolean().optional(),
  prevention: z.boolean().optional(),
})
const course = z.object({
  id: text,
  name: text,
  nameEn: text,
  system,
  grade: text,
  version: text,
  prefs: prefs.optional(),
})
const profileSchema = z.object({
  nickname: text,
  lang: z.literal('en'),
  active: z.union([system, z.literal('all')]),
  theme: z.enum(['light', 'dark', 'system']),
  courses: z.array(course),
  prefs,
  ready: z.boolean(),
})
// The DB payload contains roles, never image bytes. Media keys refer to a
// flat list of upload paths so the same trigger can reclaim every variant.
const photoMeta = z.object({
  role: z.enum(['question', 'working', 'answer', 'reference', 'combined']),
})
const submission = z.object({ myWork: text, myAnswer: text })
const retry = submission.extend({ id: text.min(1), createdAt: time, corrected: z.boolean() })
const diagnosis = z.object({
  version: z.literal(1),
  analysisStatus: z.enum([
    'correct',
    'mistake_identified',
    'possible_mistake',
    'insufficient_evidence',
    'incomplete_question',
    'recognition_uncertain',
  ]),
  course: text,
  topic: text,
  studentAnswer: text,
  correctAnswer: text,
  steps: z.array(
    z.object({
      stepNumber: z.number().int().positive(),
      content: text,
      status: z.enum(['correct', 'incorrect', 'uncertain', 'unknown']),
      feedback: text,
    }),
  ),
  firstIncorrectStep: z.number().int().positive().nullable(),
  mistakeCategory: z.enum(mistakes).nullable(),
  mistakeTitle: text,
  evidence: text,
  whyItHappened: text,
  howToFix: text,
  takeaway: text,
  keyConcepts: strings,
  needsClarification: z.boolean(),
})
const questionSchema = z.object({
  photos: z.array(photoMeta).max(4),
  primaryRole: photoMeta.shape.role.optional(),
  concepts: strings,
  status: z.enum(corrections),
  retries: z
    .array(retry)
    .refine((xs) => new Set(xs.map((x) => x.id)).size === xs.length, 'Duplicate retry ID'),
  submission: submission.optional(),
  diagnosis: diagnosis.optional(),
  outdated: z.boolean().optional(),
  categoryReview: z.enum(['accepted', 'rejected', 'edited']).optional(),
  pendingCourseIds: strings.optional(),
  pendingRecognition: z.boolean().optional(),
  teacherComments: text.optional(),
  course,
  createdAt: time,
  favorite: z.boolean(),
  demo: z.boolean(),
  title: text,
  body: text,
  options: strings,
  originalLang: text,
  unit: text,
  topic: text,
  objective: text,
  type: text,
  difficulty: z.number().int().min(1).max(5),
  vocabulary: strings,
  diagram: text,
  uncertain: strings,
  source: text,
  myAnswer: text,
  myWork: text,
  answer: text,
  answerSource: z.enum(['manual', 'ai', 'image', 'none', 'demo']),
  prefs,
  mistake: text,
  note: text,
  solution: z
    .object({
      analysis: text,
      concepts: text,
      approach: text,
      steps: strings,
      final: text,
      mistakes: text,
      summary: text,
      examAnswer: text,
      hints: strings,
      alternatives: strings.optional(),
      checklist: strings.optional(),
      vocabulary: strings,
    })
    .optional(),
})

function checkOwner(userId: string, library: Library) {
  idSchema.parse(userId)
  time.parse(library.profileUpdatedAt)
  for (const [id, date] of Object.entries(library.deleted)) {
    idSchema.parse(id)
    time.parse(date)
  }
  for (const q of library.questions) {
    if (q.userId !== userId) throw new Error('Unexpected record owner')
    idSchema.parse(q.id)
    time.parse(q.updatedAt)
  }
  if (library.draft && library.draft.userId !== userId) throw new Error('Unexpected draft owner')
}

// This is the only path that transfers ownership. Call after explicit confirmation.
// Keeping the UUID makes retries idempotent. Guest deletions and drafts stay local.
export function migrateGuest(userId: string, guest: Library, account: Library): Library {
  checkOwner(userId, account)
  const seen = new Set([...account.questions.map((q) => q.id), ...Object.keys(account.deleted)])
  const additions = guest.questions
    .filter((q) => {
      if (q.demo || seen.has(q.id) || guest.deleted[q.id]) return false
      if (q.userId !== 'guest') throw new Error('Expected a guest record')
      idSchema.parse(q.id)
      seen.add(q.id)
      return true
    })
    .map((q) => ({ ...q, userId }))
  return {
    ...account,
    ...(!account.profile.ready && guest.profile.ready
      ? { profile: guest.profile, profileUpdatedAt: new Date().toISOString() }
      : {}),
    questions: [...account.questions, ...additions],
  }
}

type Media = Record<string, string>
function mediaFields(q: Question) {
  const images: Media = { original: q.original, enhanced: q.enhanced }
  q.photos.forEach((photo, index) => {
    if (!photo.original) throw new Error('Missing photo')
    images['original' + index] = photo.original
    images['enhanced' + index] = photo.enhanced
  })
  return images
}
// Cache only references known to match immutable in-memory question objects.
// Timestamp equality alone does not prove the image is the same on two devices.
const verifiedMedia = new WeakMap<Question, Media>()
type Revision = { revision?: number; user_id: string; updated_at: string; payload: unknown; media: Media }
type QuestionRow = Revision & { id: string; deleted: boolean }
const newer = (a: string, b: string) => Date.parse(a) > Date.parse(b)

async function snapshot(db: SupabaseClient, userId: string) {
  const profile = checked(
    await db.from('profiles').select('*').eq('user_id', userId).maybeSingle(),
  ) as Revision | null
  if (profile && profile.user_id !== userId) throw new Error('Unexpected profile owner')
  const rows = new Map<string, QuestionRow>()
  let cursor = ''
  // Keyset paging also works when the project's maximum returned rows is low.
  for (;;) {
    let request = db.from('questions').select('*').eq('user_id', userId).order('id').limit(100)
    if (cursor) request = request.gt('id', cursor)
    const page = checked(await request) as QuestionRow[]
    if (!page.length) break
    for (const record of page) {
      idSchema.parse(record.id)
      if (record.user_id !== userId || record.id <= cursor) throw new Error('Invalid page')
      rows.set(record.id, record)
      cursor = record.id
    }
  }
  return { profile, rows }
}

const hex = (bytes: Uint8Array) => Array.from(bytes, (n) => n.toString(16).padStart(2, '0')).join('')
const digest = async (data: ArrayBuffer) => hex(new Uint8Array(await crypto.subtle.digest('SHA-256', data)))

async function parseImage(image: string) {
  const prefix = /^data:image\/(jpeg|png|webp);base64,/.exec(image)
  if (!prefix || image.length > 11_184_860) throw new Error('Unsupported or oversized image')
  const raw = atob(image.slice(prefix[0].length))
  const data = new Uint8Array(raw.length)
  for (let i = 0; i < raw.length; i++) data[i] = raw.charCodeAt(i)
  const contentType = 'image/' + prefix[1]
  imageDimensions(data.buffer, contentType)
  const suffix = '-' + (await digest(data.buffer)) + '.' + (prefix[1] === 'jpeg' ? 'jpg' : prefix[1])
  return { data, contentType, suffix }
}

function ownedPath(userId: string, path: string) {
  if (
    !path.startsWith(userId + '/') ||
    !/^[a-f0-9]{32}-[a-f0-9]{64}\.(jpg|png|webp)$/.test(path.slice(userId.length + 1))
  ) {
    throw new Error('Unexpected image owner or path')
  }
  return path
}

function mediaStore(db: SupabaseClient, userId: string) {
  const files = db.storage.from(bucket)
  const known = new Map<string, string>()
  async function send(images: Media, previous?: Media) {
    const refs: Media = {}
    for (const [field, image] of Object.entries(images)) {
      if (!image) continue
      const { data, contentType, suffix } = await parseImage(image)
      let path = previous?.[field]
      if (!path || !path.endsWith(suffix)) {
        path = userId + '/' + hex(crypto.getRandomValues(new Uint8Array(16))) + suffix
        checked(await db.from('question_images').insert({ user_id: userId, path }))
        checked(await files.upload(path, data.buffer, { contentType, upsert: false, cacheControl: '0' }))
      }
      refs[field] = ownedPath(userId, path)
      known.set(path, image)
    }
    return refs
  }

  async function read(path?: string, prior?: string) {
    if (!path) return ''
    ownedPath(userId, path)
    if (known.has(path)) return known.get(path)!
    if (prior && path.endsWith((await parseImage(prior)).suffix)) return prior
    const blob = checked(await files.download(path))
    if (!blob || blob.size > 8_388_608) throw new Error('Missing or oversized image')
    const data = await blob.arrayBuffer()
    const mime = path.endsWith('.jpg') ? 'image/jpeg' : path.endsWith('.webp') ? 'image/webp' : 'image/png'
    imageDimensions(data, mime)
    if (!path.includes('-' + (await digest(data)) + '.')) throw new Error('Image integrity check failed')
    const bytes = new Uint8Array(data)
    let base64 = ''
    for (let i = 0; i < bytes.length; i += 24576) {
      base64 += btoa(String.fromCharCode(...bytes.subarray(i, i + 24576)))
    }
    return 'data:' + mime + ';base64,' + base64
  }

  async function collect() {
    let lastPath: string | undefined
    for (;;) {
      const expired = checked(
        await db
          .from('question_images')
          .select('path')
          .eq('user_id', userId)
          .lte('reclaim_after', 'now')
          .order('path')
          .limit(20),
      )
      if (!expired?.length) break
      const paths = expired.map((row) => ownedPath(userId, row.path))
      if (lastPath === paths[0]) throw new Error('Image cleanup incomplete')
      lastPath = paths[0]
      checked(await files.remove(paths))
      checked(await db.from('question_images').delete().eq('user_id', userId).in('path', paths))
    }
  }
  return { send, read, collect }
}

export async function syncLibrary(
  userId: string,
  library: Library,
  options: SyncOptions = {},
): Promise<Library> {
  checkOwner(userId, library)
  const db = client()
  if ((await currentUser())?.id !== userId) throw new Error('Account changed before sync')
  const media = mediaStore(db, userId)
  let remote = await snapshot(db, userId)
  let pushed = false

  const readProfile = async (row: Revision): Promise<Profile> => ({
    ...profileSchema.parse(row.payload),
    avatar: await media.read(row.media.avatar, library.profile.avatar),
  })
  const pending = remote.profile
    ? await reconcile(
        library.profile,
        library.profileUpdatedAt,
        remote.profile.updated_at,
        () => readProfile(remote.profile!),
        options,
      )
    : { value: library.profile, at: library.profileUpdatedAt }
  if (!remote.profile || newer(pending.at, remote.profile.updated_at)) {
    const { avatar } = pending.value
    checked(
      await db.from('profiles').upsert(
        {
          user_id: userId,
          updated_at: pending.at,
          ...(remote.profile?.revision ? { revision: remote.profile.revision } : {}),
          payload: profileSchema.parse(pending.value),
          media: await media.send({ avatar }, remote.profile?.media),
        },
        { onConflict: 'user_id' },
      ),
    )
    pushed = true
  }

  const changes: QuestionRow[] = []
  for (const [id, updated_at] of Object.entries(library.deleted)) {
    if (!remote.rows.get(id)?.deleted) {
      changes.push({ user_id: userId, id, updated_at, deleted: true, payload: null, media: {} })
    }
  }
  const local = new Map(library.questions.map((q) => [q.id, q]))
  async function readQuestion(row: QuestionRow): Promise<Question> {
    const updatedAt = time.parse(row.updated_at)
    const previous = local.get(row.id)
    const verified = previous && verifiedMedia.get(previous)
    const priorImages = previous && mediaFields(previous)
    const image = (field: string) =>
      priorImages && verified?.[field] && verified[field] === row.media[field]
        ? priorImages[field]
        : media.read(row.media[field], priorImages?.[field])
    const payload = questionSchema.parse(row.payload)
    const photos: Question['photos'] = []
    for (const [index, { role }] of payload.photos.entries()) {
      const original = await image('original' + index)
      if (!original) throw new Error('Missing photo')
      photos.push({ role, original, enhanced: await image('enhanced' + index) })
    }
    const question: Question = {
      ...payload,
      id: row.id,
      userId,
      updatedAt,
      original: await image('original'),
      enhanced: await image('enhanced'),
      photos,
    }
    verifiedMedia.set(question, row.media)
    return question
  }
  for (const item of local.values()) {
    const prior = remote.rows.get(item.id)
    if (library.deleted[item.id] || prior?.deleted) continue
    const { value: q, at } = prior
      ? await reconcile(item, item.updatedAt, prior.updated_at, () => readQuestion(prior), options)
      : { value: item, at: item.updatedAt }
    if (prior && !newer(at, prior.updated_at)) {
      // A second device may have added an independent retry while offline.
      // Send only missing attempts. The DB merges them into its current row,
      // keeping the latest answer, status, timestamps and image references.
      if (!q.retries.length) continue
      const winner = questionSchema.parse(prior.payload)
      const known = new Set(winner.retries.map((r) => r.id))
      const additional = q.retries.filter((r) => !known.has(r.id))
      if (additional.length) {
        changes.push({
          ...prior,
          payload: questionSchema.parse({ ...winner, retries: [...winner.retries, ...additional] }),
        })
      }
      continue
    }
    changes.push({
      user_id: userId,
      id: q.id,
      updated_at: at,
      ...(prior?.revision ? { revision: prior.revision } : {}),
      deleted: false,
      payload: questionSchema.parse(q),
      media: await media.send(mediaFields(q), prior?.media),
    })
  }
  for (let i = 0; i < changes.length; i += 50) {
    // PostgREST uses one column list for a bulk upsert. Keep unversioned
    // inserts and tombstones separate from compare-and-swap updates.
    const page = changes.slice(i, i + 50)
    for (const rows of [page.filter((r) => r.revision), page.filter((r) => !r.revision)]) {
      if (rows.length) checked(await db.from('questions').upsert(rows, { onConflict: 'user_id,id' }))
    }
    pushed = true
  }

  // PostgreSQL may have rejected a stale concurrent write. Read the winners.
  if (pushed) remote = await snapshot(db, userId)
  const p = remote.profile
  if (!p || p.user_id !== userId) throw new Error('Missing profile')
  const profile = await readProfile(p)
  const questions: Question[] = []
  const deleted: Record<string, string> = {}
  for (const row of remote.rows.values()) {
    const updatedAt = time.parse(row.updated_at)
    if (row.deleted) {
      deleted[row.id] = updatedAt
      continue
    }
    questions.push(await readQuestion(row))
  }
  // Do not replace a local record with an incomplete remote snapshot.
  for (const id of [...local.keys(), ...Object.keys(library.deleted)]) {
    if (!remote.rows.has(id)) throw new Error('Incomplete sync')
  }
  await media.collect()
  if ((await currentUser())?.id !== userId) throw new Error('Account changed during sync')
  questions.sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt))
  return { profile, profileUpdatedAt: time.parse(p.updated_at), questions, deleted, draft: library.draft }
}

export async function deleteAccount(expectedUserId: string) {
  const db = client()
  const user = checked(await db.auth.getUser()).user
  if (!user) throw new Error('Authentication required')
  if (expectedUserId !== user.id) throw new Error('Account changed before deletion')
  const files = db.storage.from(bucket)
  let lastPath: string | undefined
  for (;;) {
    const objects = checked(await files.list(user.id, { limit: 50 }))
    if (!objects?.length) break
    const paths = objects.map((obj) => ownedPath(user.id, user.id + '/' + obj.name))
    if (lastPath === paths[0]) throw new Error('Account cleanup incomplete')
    lastPath = paths[0]
    checked(await files.remove(paths))
  }
  checked(await db.rpc('whybook_delete_account', { p_user_id: user.id }))
  if ((await currentUser())?.id === user.id) await signOut()
}
