import type { Course, SystemId, T } from '../types'
import type { Curriculum } from './config'
import { primary, middle, high } from './school'
import { chinaPrimary } from './china-primary'
import { chinaMiddle } from './china-middle'
import { chinaHigh } from './china-high'
import { ap } from './ap'
import { custom } from './custom'

const registry: Record<SystemId, Curriculum> = {
  ap,
  primary,
  middle,
  high,
  'china-primary': chinaPrimary,
  'china-middle': chinaMiddle,
  'china-high': chinaHigh,
  custom,
}
export const systems = Object.keys(registry) as SystemId[]

export function systemName(id: SystemId, t: T): string {
  return t(registry[id].label)
}

export function grades(id: SystemId): string[] {
  return [...registry[id].grades]
}

export function gradeName(grade: string, t: T): string {
  return t(grade)
}

export function catalog(system: SystemId): Course[] {
  const { subjects, defaultGrade, versions } = registry[system]
  return subjects.map(({ slug, label }) => ({
    id: system + '-' + slug,
    system,
    name: label,
    nameEn: label,
    grade: defaultGrade,
    version: versions[0],
  }))
}

export function createCustom(system: SystemId, name: string, grade: string): Course {
  const bytes = crypto.getRandomValues(new Uint8Array(16))
  const id = 'user-' + Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('')
  return { id, system, name: name.trim(), nameEn: name.trim(), grade, version: custom.versions[0] }
}

export function courseName(c: Course, t: T): string {
  if (c.id === 'ap-physics-1') return t('AP Physics 1')
  if (c.id === 'ap-physics-2') return t('AP Physics 2')
  return c.id.startsWith('user-') ? c.name : t(c.nameEn)
}

function subject(c: Course) {
  return registry[c.system].subjects.find((s) => c.system + '-' + s.slug === c.id)
}

export function versions(c: Course): string[] {
  const entry = subject(c)
  if (!entry) return [...custom.versions]
  const [first, ...rest] = registry[c.system].versions
  return [first, ...(entry.versions ?? []), ...rest]
}

export function versionName(version: string, t: T): string {
  return t(version)
}

export function topics(c: Course, t: T): string[] {
  return subject(c)?.topics.map((label) => t(label)) ?? []
}

export function questionTypes(c: Course, t: T): string[] {
  const entry = subject(c)
  const list = entry ? (entry.types ?? registry[c.system].types) : custom.types
  return list.map((type) => typeName(type, t))
}

export function typeName(type: string, t: T): string {
  return t(type)
}

export function curriculumInfo(c: Course, t: T) {
  const entry = subject(c)
  const curriculum = entry ? registry[c.system] : custom
  return {
    source: entry?.reference ?? t(curriculum.source),
    version: versionName(c.version, t),
    verified: false,
    frameworkYear: null, // Reserved for a reviewed annual course and exam description.
    rule: t(entry?.focus ?? curriculum.focus),
    terms: topics(c, t),
  }
}
