import { displayCategory } from '../types'
import { useState } from 'react'
import {
  ArrowDownWideNarrow,
  Check,
  LayoutGrid,
  List,
  ListChecks,
  Plus,
  Search,
  SlidersHorizontal,
  Bookmark,
  Trash2,
  X,
} from 'lucide-react'
import { courseName, gradeName, systemName, systems } from '../curricula'
import type { Course, Question, T, Profile } from '../types'
import { Empty, Row, Modal } from '../components/UI'

interface BookProps {
  t: T
  qs: Question[]
  p: Profile
  initial?: string
  favorites: boolean
  open: (q: Question) => void
  star: (q: Question) => void
  batch: (ids: string[], action: 'del' | 'star' | 'unstar', success: () => void) => void
  add: (course?: Course) => void
}
const defaults = {
  system: '',
  course: '',
  grade: '',
  unit: '',
  topic: '',
  difficulty: '',
  fav: '',
  period: '',
  demo: '',
  status: '',
  mistake: '',
}
type Filters = typeof defaults
const unique = (a: string[]) => [...new Set(a.filter(Boolean))]
export function Notebook({ t, qs, p, initial, favorites, open, star, batch, add }: BookProps) {
  const [needle, setNeedle] = useState('')
  const [f, apply] = useState<Filters>({
    ...defaults,
    system: p.active === 'all' ? '' : qs.find((q) => q.course.id === initial)?.course.system || p.active,
    course: initial === '@week' ? '' : initial || '',
    demo: initial === '@week' ? 'no' : '',
    period: initial === '@week' ? 'week' : '',
  })
  const [draft, setDraft] = useState<Filters>()
  const [gallery, toggle] = useState(false)
  const [multi, setMulti] = useState(false)
  const [selected, select] = useState<string[]>([])
  const [order, sort] = useState('new')
  const monday = new Date()
  monday.setHours(0, 0, 0, 0)
  monday.setDate(monday.getDate() - ((monday.getDay() + 6) % 7))
  const courses = Array.from(
    new Map([...qs.map((q) => q.course), ...p.courses].map((c) => [c.id, c])).values(),
  )
  const available = (filters: Filters) =>
    courses.filter((c) => !filters.system || c.system === filters.system)
  const label = (c: Course) =>
    courseName(c, t) +
    (courses.some((v) => v.id !== c.id && v.name === c.name) ? ' · ' + systemName(c.system, t) : '')
  const count = Object.values(f).filter(Boolean).length
  const results = qs.filter(
    (q) =>
      (!favorites || q.favorite) &&
      (!f.system || q.course.system === f.system) &&
      (!f.course || q.course.id === f.course) &&
      (!f.mistake || displayCategory(q) === f.mistake) &&
      (!f.status || q.status === f.status) &&
      (!f.grade || q.course.grade === f.grade) &&
      (!f.unit || q.unit === f.unit) &&
      (!f.topic || q.topic === f.topic) &&
      (!f.difficulty || q.difficulty === +f.difficulty) &&
      (!f.fav || q.favorite === (f.fav === 'yes')) &&
      (!f.period || new Date(q.createdAt) >= monday) &&
      (!f.demo || q.demo === (f.demo === 'yes')) &&
      [
        q.title,
        q.body,
        q.topic,
        q.unit,
        q.course.name,
        q.course.nameEn,
        q.note,
        q.myAnswer,
        q.myWork,
        ...q.concepts,
        q.diagnosis?.mistakeTitle,
        q.diagnosis?.whyItHappened,
        q.status,
        q.source,
        q.answer,
        q.type,
        displayCategory(q),
        ...q.vocabulary,
        ...q.options,
      ]
        .join(' ')
        .toLowerCase()
        .includes(needle.toLowerCase().trim()),
  )
  if (order === 'old') results.reverse()
  if (order === 'hard') results.sort((a, b) => b.difficulty - a.difficulty)
  const picked = results.filter((q) => selected.includes(q.id)).map((q) => q.id)
  const finish = () => {
    setMulti(false)
    select([])
  }
  const currentCourse = courses.find((c) => c.id === f.course)
  function filter(k: keyof Filters, name: string, values: string[], format = (v: string) => v) {
    if (!draft) return
    return (
      <label className="field">
        {name}
        <select
          aria-label={name}
          value={draft[k]}
          onChange={(e) => {
            const next = { ...draft, [k]: e.target.value }
            if (k === 'system') next.course = ''
            if (k === 'system' || k === 'course') {
              next.grade = ''
              next.topic = ''
              next.unit = ''
            }
            setDraft(next)
          }}
        >
          <option value="">{t('All')}</option>
          {unique(values).map((v) => (
            <option key={v} value={v}>
              {format(v)}
            </option>
          ))}
        </select>
      </label>
    )
  }
  const scope = qs.filter(
    (q) =>
      draft &&
      (!draft.system || q.course.system === draft.system) &&
      (!draft.course || q.course.id === draft.course),
  )
  return (
    <main className="wrap book">
      <header className="between page-header">
        <div>
          <h1>{favorites ? t('Favorites') : t('Notebook')}</h1>
          <small>
            {results.length}
            {results.length === 1 ? t(' question') : t(' questions')}
          </small>
        </div>
        <button className="btn primary" onClick={() => add(currentCourse)}>
          <Plus />
          {t('Add question')}
        </button>
      </header>
      <div className="search-tools">
        <label className="search">
          <Search size={20} />
          <input
            type="search"
            aria-label={t('Search questions')}
            placeholder={t('Search questions, topics or notes')}
            value={needle}
            onChange={(e) => setNeedle(e.target.value)}
          />
        </label>
        <button className={'btn ' + (count ? 'soft' : '')} onClick={() => setDraft(f)}>
          <SlidersHorizontal />
          {t('Filters')}
          {count ? ' · ' + count : ''}
        </button>
        <label className="sort-btn btn" aria-label={t('Sort')}>
          <ArrowDownWideNarrow />
          <span>{{ new: t('Newest'), old: t('Oldest'), hard: t('Hardest') }[order]}</span>
          <select aria-label={t('Sort')} value={order} onChange={(e) => sort(e.target.value)}>
            <option value="new">{t('Newest')}</option>
            <option value="old">{t('Oldest')}</option>
            <option value="hard">{t('Hardest')}</option>
          </select>
        </label>
      </div>
      <div className="book-tabs">
        <div className="chips">
          <button
            className={!f.course ? 'selected' : ''}
            onClick={() => apply({ ...f, course: '', unit: '', topic: '', grade: '' })}
          >
            {t('All subjects')}
          </button>
          {available(f).map((c) => (
            <button
              key={c.id}
              className={f.course === c.id ? 'selected' : ''}
              onClick={() => apply({ ...f, course: c.id, unit: '', topic: '', grade: '' })}
            >
              {label(c)}
            </button>
          ))}
        </div>
        <div>
          <button className="link" onClick={() => (multi ? finish() : setMulti(true))}>
            <ListChecks />
            {multi ? t('Done') : t('Select')}
          </button>
          <button
            className="icon-btn"
            title={gallery ? t('List view') : t('Image view')}
            aria-label={gallery ? t('List view') : t('Image view')}
            onClick={() => toggle(!gallery)}
          >
            {gallery ? <List /> : <LayoutGrid />}
          </button>
        </div>
      </div>
      {count > 0 && (
        <div className="filters-active">
          {[
            f.system && systemName(f.system as Course['system'], t),
            currentCourse && label(currentCourse),
            f.grade && gradeName(f.grade, t),
            f.unit,
            f.mistake,
            f.status,
            f.topic,
            f.difficulty && f.difficulty + '★',
            f.period && t('This week'),
            f.fav && (f.fav === 'yes' ? t('Bookmarked') : t('Not bookmarked')),
            f.demo && (f.demo === 'yes' ? t('Samples') : t('My own')),
          ]
            .filter(Boolean)
            .join(' · ')}
          <button className="link" onClick={() => apply(defaults)}>
            <X />
            {t('Reset filters')}
          </button>
        </div>
      )}
      {multi && (
        <div className="batch panel">
          <button
            className="link"
            onClick={() => select(picked.length === results.length ? [] : results.map((q) => q.id))}
          >
            <Check />
            {t('All')} ({picked.length})
          </button>
          <button
            className="link"
            disabled={!picked.length}
            onClick={() => batch(picked, favorites ? 'unstar' : 'star', finish)}
          >
            <Bookmark />
            {favorites ? t('Remove') : t('Favorite')}
          </button>
          <button
            className="link danger-text"
            disabled={!picked.length}
            onClick={() => batch(picked, 'del', finish)}
          >
            <Trash2 />
            {t('Delete')}
          </button>
        </div>
      )}
      {results.length ? (
        <div className={'notebook-grid ' + (gallery ? 'gallery' : '')}>
          {results.map((q) => (
            <Row
              key={q.id}
              q={q}
              t={t}
              open={() => open(q)}
              star={() => star(q)}
              chosen={multi && picked.includes(q.id)}
              select={
                multi
                  ? () =>
                      select(picked.includes(q.id) ? picked.filter((id) => id !== q.id) : [...picked, q.id])
                  : undefined
              }
            />
          ))}
        </div>
      ) : (
        <Empty
          title={
            needle || count
              ? t('No matches')
              : favorites
                ? t('No favorites yet')
                : t('Your notebook is empty')
          }
          desc={favorites ? t('Bookmark a question to see it here.') : ''}
        >
          {count || needle ? (
            <button
              className="btn"
              onClick={() => {
                apply(defaults)
                setNeedle('')
              }}
            >
              {t('Reset search and filters')}
            </button>
          ) : (
            <button className="btn primary" onClick={() => add()}>
              {t('Add question')}
            </button>
          )}
        </Empty>
      )}
      {draft && (
        <Modal title={t('Filter questions')} t={t} onClose={() => setDraft(undefined)}>
          <div className="field-grid">
            {filter('system', t('Curriculum'), systems, (v) => systemName(v as Course['system'], t))}
            {filter(
              'course',
              t('Subject'),
              available(draft).map((c) => c.id),
              (v) => label(courses.find((c) => c.id === v)!),
            )}
            {filter(
              'grade',
              t('Grade'),
              scope.map((q) => q.course.grade),
              (v) => gradeName(v, t),
            )}
            {filter('difficulty', t('Difficulty'), ['1', '2', '3', '4', '5'], (v) => '★'.repeat(+v))}
            {filter(
              'unit',
              t('Unit'),
              scope.map((q) => q.unit),
            )}
            {filter(
              'topic',
              t('Topic'),
              scope.map((q) => q.topic),
            )}
            {filter(
              'mistake',
              t('Mistake category'),
              scope.map((q) => displayCategory(q)),
            )}
            {filter('status', t('Correction status'), ['Unreviewed', 'Needs Correction', 'Corrected'])}
            {!favorites &&
              filter('fav', t('Favorite'), ['yes', 'no'], (v) =>
                v === 'yes' ? t('Bookmarked') : t('Not bookmarked'),
              )}
            {filter('demo', t('Origin'), ['no', 'yes'], (v) => (v === 'yes' ? t('Samples') : t('My own')))}
            {filter('period', t('Added'), ['week'], () => t('This week'))}
          </div>
          <footer className="actions">
            <button className="btn" onClick={() => setDraft(defaults)}>
              {t('Reset')}
            </button>
            <button
              className="btn primary"
              onClick={() => {
                apply(draft)
                setDraft(undefined)
              }}
            >
              {t('Apply filters')}
            </button>
          </footer>
        </Modal>
      )}
    </main>
  )
}
