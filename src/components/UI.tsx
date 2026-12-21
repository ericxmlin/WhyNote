import { displayCategory } from '../types'
import { useEffect, useRef, type ReactNode, type CSSProperties } from 'react'
import {
  Atom,
  Bookmark,
  BookOpen,
  ChartNoAxesCombined,
  CodeXml,
  Dna,
  FlaskConical,
  Languages,
  Leaf,
  Library,
  Star,
  X,
} from 'lucide-react'
import { courseName, gradeName } from '../curricula'
import type { Course, Question, T } from '../types'
import { MathText } from './MathText'

export function Modal({
  title,
  children,
  onClose,
  t,
  style,
}: {
  title: string
  children: ReactNode
  onClose: () => void
  t: T
  style?: CSSProperties
}) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const dialog = ref.current!
    dialog.showModal()
    return () => dialog.close()
  }, [])
  return (
    <dialog
      className="modal"
      ref={ref}
      onCancel={(e) => {
        e.preventDefault()
        onClose()
      }}
      aria-label={title}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose()
      }}
      style={style}
    >
      <div>
        <header className="between">
          <h2>{title}</h2>
          <button className="icon-btn" aria-label={t('Close')} onClick={onClose}>
            <X />
          </button>
        </header>
        {children}
      </div>
    </dialog>
  )
}
export function Empty({ title, desc, children }: { title: string; desc?: string; children?: ReactNode }) {
  return (
    <div className="empty panel">
      <span className="icon-tile">
        <Library />
      </span>
      <h3>{title}</h3>
      {desc && <p>{desc}</p>}
      {children}
    </div>
  )
}
export function Confirm({
  t,
  title,
  desc,
  ok,
  run,
  onClose,
  danger = false,
}: {
  t: T
  title: string
  desc: string
  ok: string
  run: () => void
  onClose: () => void
  danger?: boolean
}) {
  return (
    <Modal {...{ t, title, onClose }}>
      <p>{desc}</p>
      <footer className="actions">
        <button className="btn" onClick={onClose}>
          {t('Cancel')}
        </button>
        <button className={'btn ' + (danger ? 'danger' : 'primary')} onClick={run}>
          {ok}
        </button>
      </footer>
    </Modal>
  )
}
const kind = (id: string) =>
  id.includes('chemistry')
    ? 'chem'
    : /math|calcul|statistics/.test(id)
      ? 'math'
      : id.includes('physics')
        ? 'phys'
        : id.includes('biology')
          ? 'bio'
          : id.includes('computer')
            ? 'code'
            : /english|chinese/.test(id)
              ? 'lang'
              : id.includes('science')
                ? 'science'
                : 'other'
const colors = {
  chem: '#12af92',
  math: '#4f6ef7',
  phys: '#ff9541',
  bio: '#9164df',
  code: '#455eca',
  lang: '#fa758d',
  science: '#39af6e',
  other: '#5c74eb',
}
export function courseStyle(c: Course) {
  return { '--c': colors[kind(c.id)] } as CSSProperties
}
export function CourseIcon({ c }: { c: Course }) {
  const k = kind(c.id)
  const Icon = {
    chem: FlaskConical,
    math: ChartNoAxesCombined,
    phys: Atom,
    bio: Dna,
    code: CodeXml,
    lang: Languages,
    science: Leaf,
    other: BookOpen,
  }[k]
  return (
    <span className="course-icon" style={courseStyle(c)}>
      {k === 'math' ? (
        <svg
          viewBox="0 0 24 24"
          aria-hidden
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
        >
          <path d="M5 2v20M2 19h20M8 5q5 22 12 0" />
        </svg>
      ) : (
        <Icon />
      )}
    </span>
  )
}
export function Difficulty({ n, t }: { n: number; t: T }) {
  return (
    <span className="difficulty" aria-label={t('Difficulty') + ' ' + n + '/5'}>
      {[1, 2, 3, 4, 5].map((v) => (
        <Star key={v} className={v <= n ? 'lit' : ''} size={14} fill="currentColor" strokeWidth={1} />
      ))}
    </span>
  )
}
export function dateText(iso: string, t: T, short = false) {
  const d = new Date(iso),
    today = new Date()
  if (short && d.toDateString() === today.toDateString())
    return t('Today') + ' ' + d.toTimeString().slice(0, 5)
  today.setDate(today.getDate() - 1)
  if (short && d.toDateString() === today.toDateString())
    return t('Yesterday') + ' ' + d.toTimeString().slice(0, 5)
  return d.toLocaleDateString(t('en-US'), {
    month: 'short',
    day: 'numeric',
    year: short && d.getFullYear() === new Date().getFullYear() ? undefined : 'numeric',
  })
}
export function Thumb({ q }: { q: Question }) {
  if (q.enhanced || q.original)
    return <img className="thumb" loading="lazy" alt="" src={q.enhanced || q.original} />
  return (
    <span className="thumb paper-thumb" aria-hidden>
      <span>
        <MathText text={q.body || q.title} />
      </span>
    </span>
  )
}
export function Favorite({ q, t, act }: { q: Question; t: T; act: () => void }) {
  const label = t(q.favorite ? 'Remove favorite' : 'Add to favorites')
  return (
    <button
      type="button"
      className={'icon-btn fav ' + (q.favorite ? 'is-fav' : '')}
      onClick={act}
      aria-label={label}
      title={label}
      aria-pressed={q.favorite}
    >
      <Bookmark fill={q.favorite ? 'currentColor' : 'none'} />
    </button>
  )
}
export function CourseTag({ c, t }: { c: Course; t: T }) {
  return (
    <span className="course-tag" style={courseStyle(c)}>
      {courseName(c, t)}
    </span>
  )
}
export function Row({
  q,
  t,
  open,
  star,
  select,
  chosen,
  recent = false,
}: {
  q: Question
  t: T
  open: () => void
  star: () => void
  select?: () => void
  chosen?: boolean
  recent?: boolean
}) {
  return (
    <article className={'question-row' + (recent ? ' recent' : '') + (chosen ? ' chosen' : '')}>
      <button className="row-main" onClick={select || open}>
        {select && <span className={'boxmark' + (chosen ? ' on' : '')}>{chosen ? '✓' : ''}</span>}
        <Thumb q={q} />
        <span className="row-desc">
          <span className="row-name">
            <strong className="ellipsis">{q.title || q.body || t('Photo question')}</strong>
            {q.demo && <span className="demo-tag">{t('Sample')}</span>}
          </span>
          {!recent && (
            <span className="row-excerpt ellipsis">
              <span className={'correction st-' + q.status.split(' ')[0]}>{t(q.status)}</span>
              {displayCategory(q) ? ' · ' + t(displayCategory(q)) : ''}
            </span>
          )}
          <span className="row-meta">
            <CourseTag c={q.course} t={t} />
            {!recent && <small>{gradeName(q.course.grade, t)}</small>}
            {q.topic && <small className="ellipsis">{q.topic}</small>}
          </span>
        </span>
        <span className="row-tail">
          <Difficulty n={q.difficulty} t={t} />
          <small>{dateText(q.createdAt, t, recent)}</small>
        </span>
      </button>
      {!select && <Favorite q={q} t={t} act={star} />}
    </article>
  )
}
