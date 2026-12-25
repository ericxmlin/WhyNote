import { get, set, keys, delMany } from 'idb-keyval'
import type { Question } from '../types'

// Isolate edits by owner and record. A new, unrelated question can have its own draft.
const prefix = (userId: string) => 'whybook-edit:' + userId + ':'
const key = (q: Question) => prefix(q.userId) + q.id
export type EditBackup = { question: Question; basedOn: string }
export function backupEdit(question: Question, basedOn: string) {
  return set(key(question), { question, basedOn })
}
export async function readEdit(q: Question) {
  const stored = await get<EditBackup>(key(q))
  if (stored?.question.id === q.id && stored.question.userId === q.userId) return stored
}
export async function clearEdits(userId: string, ids?: string[]) {
  const start = prefix(userId)
  const list = ids
    ? ids.map((id) => start + id)
    : (await keys()).filter((k) => typeof k === 'string' && k.startsWith(start))
  if (list.length) await delMany(list)
}
