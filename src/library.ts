import { create } from 'zustand'
import { get, set, setMany, delMany } from 'idb-keyval'
import { type User } from '@supabase/supabase-js'
import { catalog, samples } from './curricula'
import { cloudEnabled, currentUser, onAuth, syncLibrary, migrateGuest } from './services/cloud'
import { clearEdits } from './services/editDraft'
import { syncBase, SyncConflict, type Choice, type SyncBase } from './services/syncMerge'
import type { Course, Library, Prefs, Profile, Question } from './types'

export const guest = 'guest'
const key = (id: string) => 'whybook-v1:' + id
const baseKey = (id: string) => 'whybook-sync-base:' + id
const importKey = (id: string) => 'whybook-import-offered:' + id
const draftKey = (id: string) => 'whybook-draft:' + id
// Separate draft writes from the potentially large archive. Saving a new
// question and clearing its draft commit together in one IDB transaction.
const persist = (id: string, lib: Library, base?: SyncBase) => {
  const { draft, ...archive } = lib
  return setMany([
    [key(id), archive],
    [draftKey(id), draft],
    ...(base ? [[baseKey(id), base] as [string, SyncBase]] : []),
  ])
}
export const now = () => new Date().toISOString()
// A clock correction or two edits in the same millisecond should not hide
// a pending change from the last accepted revision.
const editedAt = (prior: string) => new Date(Math.max(Date.now(), Date.parse(prior) + 1)).toISOString()
export function uid() {
  if (crypto.randomUUID) return crypto.randomUUID()
  const a = crypto.getRandomValues(new Uint8Array(16))
  a[6] = (a[6] & 15) | 64
  a[8] = (a[8] & 63) | 128
  return Array.from(
    a,
    (n, i) => ([4, 6, 8, 10].includes(i) ? '-' : '') + n.toString(16).padStart(2, '0'),
  ).join('')
}
export function newLibrary(userId: string): Library {
  const demo = userId === guest && import.meta.env.VITE_MODE !== 'live'
  const questions = demo ? samples(userId) : []
  const prefs: Prefs = {
    contrast: true,
    mode: 'detailed',
    inScope: true,
    exam: true,
    vocabulary: true,
    collapse: false,
  }
  return {
    questions,
    profile: {
      nickname: '',
      avatar: '',
      lang: 'en',
      theme: 'light',
      courses: catalog('ap').slice(0, 4),
      active: 'all',
      prefs,
      ready: false,
    },
    deleted: {},
    profileUpdatedAt: new Date(0).toISOString(),
  }
}
export function newQuestion(userId: string, profile: Profile, course?: Course): Question {
  const c =
    course ||
    profile.courses.find((c) => profile.active === 'all' || c.system === profile.active) ||
    catalog(profile.active === 'all' ? 'high' : profile.active)[0] ||
    catalog('high')[0]
  return {
    userId,
    id: uid(),
    course: c,
    createdAt: now(),
    updatedAt: now(),
    demo: false,
    favorite: false,
    title: '',
    body: '',
    options: [],
    originalLang: c.system === 'ap' ? 'en' : profile.lang,
    unit: '',
    topic: '',
    objective: '',
    type: '',
    difficulty: 3,
    vocabulary: [],
    diagram: '',
    uncertain: [],
    original: '',
    enhanced: '',
    photos: [],
    concepts: [],
    status: 'Unreviewed',
    retries: [],
    source: '',
    myAnswer: '',
    myWork: '',
    answer: '',
    answerSource: 'none',
    prefs: c.prefs || profile.prefs,
    mistake: '',
    note: '',
  }
}
type Store = {
  lib?: Library
  id: string
  user: User | null
  recovery: boolean
  fail: boolean
  localError: boolean
  sync: 'idle' | 'syncing' | 'synced' | 'error'
  conflict?: SyncConflict
  offerImport?: boolean
}
export const useLibrary = create<Store>(() => ({
  id: '',
  user: null,
  recovery: false,
  fail: false,
  localError: false,
  sync: 'idle',
}))
const { getState: read, setState: write } = useLibrary
let chain: Promise<unknown> = Promise.resolve()
function transaction<T>(fn: () => Promise<T>) {
  const p = chain.then(fn)
  chain = p.catch(() => {})
  return p
}
let session = 0
let base: SyncBase | undefined
let choices: Record<string, Choice> = {}
let retries = 0
let timer: ReturnType<typeof setTimeout>
async function open(user: User | null) {
  const id = user?.id || guest
  if (read().id === id && !read().fail) return
  const mySession = ++session
  clearTimeout(timer)
  base = undefined
  choices = {}
  retries = 0
  write({
    conflict: undefined,
    offerImport: false,
    id,
    user,
    lib: undefined,
    fail: false,
    localError: false,
    sync: 'idle',
  })
  try {
    await transaction(async () => {
      let lib = await get<Library>(key(id))
      if (!lib) {
        lib = newLibrary(id)
        await persist(id, lib)
      } else lib.draft = (await get<Question>(draftKey(id))) ?? lib.draft
      if (user) {
        const previous = await get<SyncBase>(baseKey(id))
        const guestData = !(await get(importKey(id))) ? await get<Library>(key(guest)) : undefined
        if (session !== mySession) return
        base = previous
        write({ offerImport: !!guestData?.questions.some((q) => !q.demo && !guestData.deleted[q.id]) })
      }
      if (session === mySession) write({ lib })
    })
    if (user && mySession === session) await sync()
  } catch {
    if (session === mySession) write({ fail: true })
  }
}
export async function boot() {
  let knownUser: User | null = null
  if (cloudEnabled) {
    onAuth((user, event) => {
      if (event === 'PASSWORD_RECOVERY') write({ recovery: true })
      if (event === 'SIGNED_OUT') write({ recovery: false })
      void open(user)
    })
    knownUser = await currentUser().catch(() => null)
    window.addEventListener('online', () => {
      void sync()
    })
    window.addEventListener('focus', () => {
      if (read().user) void sync()
    })
  }
  if (!read().id) await open(knownUser)
}
function schedule(delay = 1200) {
  clearTimeout(timer)
  timer = setTimeout(() => void sync(), delay)
}
export async function sync() {
  const { lib, user, sync: status } = read()
  if (!user || !lib || status === 'syncing') return
  const at = session
  clearTimeout(timer)
  if (!navigator.onLine) {
    write({ sync: 'error' })
    return
  }
  write({ sync: 'syncing' })
  try {
    const merged = await syncLibrary(user.id, lib, { base, choices })
    if (at !== session) return
    const nextBase = await syncBase(merged, base)
    await transaction(async () => {
      if (at !== session) return
      if (lib !== read().lib) {
        write({ sync: 'idle' })
        schedule()
        return
      }
      const next = { ...merged, draft: lib.draft }
      await persist(user.id, next, nextBase)
      const removed = Object.keys(next.deleted).filter((id) => !lib.deleted[id])
      if (removed.length) await clearEdits(user.id, removed)
      if (at !== session) return
      base = nextBase
      retries = 0
      choices = {}
      write({ lib: next, sync: 'synced', conflict: undefined })
    })
  } catch (err) {
    if (at !== session) return
    const conflict = err instanceof SyncConflict ? err : undefined
    write({ sync: 'error', conflict })
    if (!conflict && navigator.onLine && retries < 4) schedule(2500 * 2 ** retries++)
  }
}
export async function forgetAccount(id: string) {
  await transaction(async () => {
    await delMany([key(id), draftKey(id), baseKey(id), importKey(id)])
    await clearEdits(id)
  })
}
export async function update(fn: (lib: Library) => Library, syncAfter = true, expected = read().id) {
  const at = session
  return transaction(async () => {
    const { lib, id } = read()
    if (at !== session || id !== expected || !lib) throw Error('Session changed')
    const next = fn(lib)
    try {
      if (syncAfter) await persist(id, next)
      else await set(draftKey(id), next.draft)
    } catch (e) {
      write({ localError: true })
      throw e
    }
    if (at !== session) return
    write({
      lib: next,
      localError: false,
      ...(id !== guest && syncAfter && read().sync !== 'syncing' ? { sync: 'idle' as const } : {}),
    })
    if (id !== guest && syncAfter) schedule()
  })
}
export function saveProfile(profile: Profile) {
  return update((lib) => ({ ...lib, profile, profileUpdatedAt: editedAt(lib.profileUpdatedAt) }))
}
export function saveQuestion(q: Question) {
  return update(
    (lib) => {
      const prior = lib.questions.find((it) => it.id === q.id)
      const created = !prior
      const updatedAt = prior ? editedAt(prior.updatedAt) : now()
      const next = {
        ...q,
        submission: q.submission ?? { myAnswer: q.myAnswer, myWork: q.myWork },
        createdAt: created ? updatedAt : q.createdAt,
        updatedAt,
        favorite: q.favorite,
      }
      const add = created && !lib.profile.courses.some((c) => c.id === q.course.id)
      return {
        ...lib,
        questions: [next, ...lib.questions.filter((it) => it.id !== q.id)],
        draft: lib.draft?.id === q.id ? undefined : lib.draft,
        ...(add
          ? {
              profile: { ...lib.profile, courses: [...lib.profile.courses, q.course] },
              profileUpdatedAt: editedAt(lib.profileUpdatedAt),
            }
          : {}),
      }
    },
    true,
    q.userId,
  )
}
export async function remove(ids: string[]) {
  const owner = read().id
  await update(
    (lib) => ({
      ...lib,
      questions: lib.questions.filter((q) => !ids.includes(q.id)),
      deleted: { ...lib.deleted, ...Object.fromEntries(ids.map((id) => [id, now()])) },
    }),
    true,
    owner,
  )
  await clearEdits(owner, ids)
}
export function favorite(ids: string[], value?: boolean) {
  return update((lib) => ({
    ...lib,
    questions: lib.questions.map((q) =>
      ids.includes(q.id) ? { ...q, updatedAt: editedAt(q.updatedAt), favorite: value ?? !q.favorite } : q,
    ),
  }))
}
export function draft(q?: Question) {
  return update((lib) => ({ ...lib, draft: q }), false, q?.userId)
}
export async function migrate() {
  const id = read().id
  if (!read().user) return
  const guestData = await get<Library>(key(guest))
  if (!guestData || !guestData.questions.some((q) => !q.demo)) return false
  let imported = false
  await update(
    (account) => {
      const next = migrateGuest(id, guestData, account)
      imported = next.questions.length > account.questions.length
      return imported ? next : account
    },
    true,
    id,
  )
  return imported
}

export async function decideImport(copy: boolean) {
  const { id, user } = read()
  if (!user) return
  if (copy) await migrate()
  if (read().id !== id) return
  try {
    await set(importKey(id), true)
  } finally {
    if (read().id === id) write({ offerImport: false })
  }
}

export function resolveConflict(conflict: SyncConflict, keep: Choice['keep']) {
  if (read().conflict !== conflict) return
  choices[conflict.id] = { local: conflict.local, remote: conflict.remote, keep }
  write({ conflict: undefined })
  return sync()
}
