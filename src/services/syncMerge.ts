import type { Library, Profile, Question } from '../types'

// Keep only per-group digests on the device. The last accepted revision
// lets us separate an offline edit from a stale copy without duplicating photos.
type Groups = Record<string, object>
type Base = { at: string; hashes: Record<string, string> }
export type SyncBase = Record<string, Base>
export type Choice = { local: string; remote: string; keep: 'local' | 'cloud' }
export type SyncOptions = { base?: SyncBase; choices?: Record<string, Choice> }

export class SyncConflict extends Error {
  constructor(
    readonly id: string,
    readonly title: string,
    readonly groups: string[],
    readonly local: string,
    readonly remote: string,
    readonly previews: [string, string],
  ) {
    super('Review edits made on two devices.')
  }
}

// Keep source images, text, and analysis together. Combining different
// revisions of these fields could attach feedback to the wrong submission.
function split(value: Profile | Question): Groups {
  if ('course' in value) {
    const { note, status, favorite, retries, submission, updatedAt, ...work } = value
    return { note: { note }, status: { status }, favorite: { favorite }, work }
  }
  const { nickname, avatar, theme, prefs, ...courses } = value
  return { nickname: { nickname }, avatar: { avatar }, theme: { theme }, preferences: { prefs }, courses }
}

async function hashes(groups: Groups) {
  const result: Record<string, string> = {}
  for (const [key, fields] of Object.entries(groups)) {
    const canonical = JSON.stringify(fields, (_, v) =>
      v && typeof v === 'object' && !Array.isArray(v)
        ? Object.fromEntries(
            Object.keys(v)
              .sort()
              .map((k) => [k, v[k]]),
          )
        : v,
    )
    const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(canonical))
    result[key] = btoa(String.fromCharCode(...new Uint8Array(digest)))
  }
  return result
}

export async function syncBase(lib: Library, prior: SyncBase = {}) {
  const result: SyncBase = {}
  const add = async (id: string, at: string, row: Profile | Question) => {
    result[id] = prior[id]?.at === at ? prior[id] : { at, hashes: await hashes(split(row)) }
  }
  await add('profile', lib.profileUpdatedAt, lib.profile)
  for (const q of lib.questions) await add(q.id, q.updatedAt, q)
  return result
}

function preview(value: Profile | Question, fields: string[]) {
  if (!('course' in value))
    return [value.nickname, value.theme, value.courses.map((c) => c.nameEn).join(', ')]
      .filter(Boolean)
      .join(' · ')
  return [
    fields.includes('note') && (value.note || '(Empty note)'),
    fields.includes('status') && value.status,
    fields.includes('work') && [value.body, value.myWork, value.myAnswer].filter(Boolean).join(' · '),
  ]
    .filter(Boolean)
    .join(' · ')
    .slice(0, 300)
}

export async function reconcile<T extends Profile | Question>(
  local: T,
  localTime: string,
  remoteTime: string,
  readCloud: () => Promise<T>,
  { base, choices }: SyncOptions,
) {
  const id = 'course' in local ? local.id : 'profile'
  const previous = base?.[id]
  // Untracked v1.0 archives retain their previous timestamp policy until the
  // first successful sync. Unedited v1.1 copies always follow the cloud.
  if (!previous) return { value: local, at: localTime }
  if (previous.at === localTime) return { value: local, at: remoteTime }
  const at = new Date(Math.max(Date.parse(localTime), Date.parse(remoteTime) + 1)).toISOString()
  if (previous.at === remoteTime) return { value: local, at }
  const remote = await readCloud()
  const left = split(local)
  const right = split(remote)
  const a = await hashes(left)
  const b = await hashes(right)
  const choice = choices?.[id]
  const keep = choice?.local === localTime && choice.remote === remoteTime ? choice.keep : undefined
  const conflicts: string[] = []
  const value = { ...local }
  for (const field of Object.keys(left)) {
    if (a[field] === b[field] || b[field] === previous.hashes[field]) continue
    if (a[field] !== previous.hashes[field]) {
      conflicts.push(field)
      if (keep !== 'cloud') continue
    }
    // Deletions of optional fields (for example invalidated AI output)
    // must clear the old local values as well.
    for (const key of Object.keys(left[field])) Reflect.deleteProperty(value, key)
    Object.assign(value, right[field])
  }
  if (conflicts.length && !keep) {
    throw new SyncConflict(
      id,
      'course' in local ? local.title : 'Profile',
      conflicts,
      localTime,
      remoteTime,
      [preview(local, conflicts), preview(remote, conflicts)],
    )
  }
  // The database also enforces append-only retries and immutable submissions.
  if ('course' in value && 'course' in remote) {
    const seen = new Set(remote.retries.map((r) => r.id))
    value.retries = [...remote.retries, ...value.retries.filter((r) => !seen.has(r.id))]
    value.submission = remote.submission ?? value.submission
  }
  return { value, at }
}
