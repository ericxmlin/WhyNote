import { asset } from '../assets'
import { BookOpen, Bookmark, ChevronRight, Image as Picture, PenLine, Plus, X } from 'lucide-react'
import { courseName } from '../curricula'
import type { Library, Question, T } from '../types'
import { CourseIcon, Empty } from '../components/UI'
import { weeklyProgress } from '../progress'
import './home.css'

type HomeProps = {
  t: T
  lib: Library
  qs: Question[]
  setup: () => void
  courses: () => void
  view: (courseId?: string, starred?: boolean) => void
  open: (q: Question) => void
  add: (via: 'album' | 'text') => void
  resume: () => void
  discard: () => void
}

function displayDate(q: Question, t: T) {
  const day = new Date(q.createdAt),
    now = new Date()
  if (day.toDateString() === now.toDateString()) return t('Today')
  now.setDate(now.getDate() - 1)
  return now.toDateString() === day.toDateString()
    ? t('Yesterday')
    : day.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
}

export function Home({ t, lib, qs, setup, courses, view, open, add, resume, discard }: HomeProps) {
  const { profile: p, draft } = lib
  const { count, corrected, percent } = weeklyProgress(qs)
  const visible = p.courses.filter((c) => p.active === 'all' || c.system === p.active)
  const active = visible.length ? visible : [...new Map(qs.map((q) => [q.course.id, q.course])).values()]
  const real = qs.filter((q) => !q.demo)
  const recent = real.length ? real : qs
  const manual = (
    <button className="enter-question" onClick={() => add('text')}>
      <PenLine size={17} />
      {t('Enter Manually')}
    </button>
  )
  return (
    <main className="home wrap">
      <div className="dash">
        <section className="focus-card">
          <img src={asset('/notebook.svg')} alt="" className="pad-art" />
          <h1>{t('AI Mistake Analysis')}</h1>
          <p>{t('Find out where you went wrong.')}</p>
          <div className="hero-actions">
            <button className="import-btn" onClick={() => add('album')}>
              <Picture />
              {t('Import Photo')}
            </button>
            {manual}
          </div>
        </section>
        <section className="week-card panel">
          <button
            className="week-body"
            onClick={() => (count ? view('@week') : add('text'))}
            aria-label={count ? t('Review this week’s questions') : t('Add your first question this week')}
          >
            <span className="progress-ring">
              <svg viewBox="0 0 100 100" aria-hidden>
                <circle cx="50" cy="50" r="43" strokeWidth="10" fill="none" stroke="currentColor" />
                <circle
                  cx="50"
                  cy="50"
                  r="43"
                  pathLength="100"
                  strokeDasharray={percent + ' 100'}
                  transform="rotate(-90 50 50)"
                  strokeWidth="10"
                  fill="none"
                  stroke="#32c5a4"
                  strokeLinecap="round"
                />
              </svg>
              <b>{percent}%</b>
            </span>
            <span className="week-copy">
              <strong>{t('Weekly Progress')}</strong>
              {count ? (
                <span>
                  <b>
                    {corrected} {t('of')} {count}
                  </b>{' '}
                  {count === 1 ? t('mistake corrected') : t('mistakes corrected')}
                </span>
              ) : (
                <span>{t('No questions added this week')}</span>
              )}
            </span>
          </button>
          <div className="week-data">
            <button onClick={() => view()}>
              <BookOpen />
              {t('My questions')}
              <b>{real.length}</b>
            </button>
            <button onClick={() => view(undefined, true)}>
              <Bookmark />
              {t('Favorites')}
              <b>{qs.filter((q) => q.favorite).length}</b>
            </button>
          </div>
        </section>
      </div>
      {draft && (
        <div className="draft panel">
          <button onClick={resume}>
            <BookOpen size={19} />
            <b>{t('Resume draft')}</b>
            <span className="ellipsis">{draft.title || draft.body || t('Untitled')}</span>
          </button>
          <button aria-label={t('Discard draft')} className="icon-btn" onClick={discard}>
            <X size={18} />
          </button>
        </div>
      )}
      <div className="lower">
        <section className="block newest">
          <header className="between">
            <h2>{t('Recently Added')}</h2>
            <button className="link" onClick={() => view()}>
              {t('View all')} <ChevronRight />
            </button>
          </header>
          {recent.length ? (
            <div className="panel recent-list">
              {recent.slice(0, 4).map((q) => (
                <button className="recent-question" key={q.id} onClick={() => open(q)}>
                  <CourseIcon c={q.course} />
                  <span className="recent-copy">
                    <strong>
                      {q.demo && q.title === 'Minimum of a Quadratic Function'
                        ? t('Minimum of a Quadratic')
                        : q.title || q.body || t('Photo question')}
                    </strong>
                    <small>
                      {q.demo ? t('Sample') + ' · ' : ''}
                      {q.course.id === 'high-math' ? t('High School Math') : courseName(q.course, t)} ·{' '}
                      {displayDate(q, t)}
                    </small>
                  </span>
                  <ChevronRight size={18} />
                </button>
              ))}
            </div>
          ) : (
            <Empty
              title={t('Your notebook is ready')}
              desc={t('Import a photo or type your first question.')}
            />
          )}
          <div className="home-quick">{manual}</div>
        </section>
        <section className="block course-area">
          <header className="between">
            <h2>{t('My Courses')}</h2>
            <button className="link" onClick={courses}>
              {t('Manage')} <ChevronRight />
            </button>
          </header>
          {active.length ? (
            <div className="course-grid">
              {active.map((c) => {
                const n = real.filter((q) => q.course.id === c.id).length
                const hasDemo = qs.some((q) => q.demo && q.course.id === c.id)
                return (
                  <button key={c.id} className="course panel" onClick={() => view(c.id)}>
                    <CourseIcon c={c} />
                    <span>
                      <strong>{courseName(c, t)}</strong>
                      <small>
                        {!n && hasDemo
                          ? t('Sample question')
                          : n + ' ' + (n === 1 ? t('question') : t('questions'))}
                      </small>
                    </span>
                  </button>
                )
              })}
            </div>
          ) : (
            <button className="panel add-course" onClick={courses}>
              <Plus />
              {t('Add courses')}
            </button>
          )}
        </section>
      </div>
      {!p.ready && (
        <aside className="start-here">
          <div>
            <strong>{t('Every mistake has a why.')}</strong>
            <p>{t('Choose your courses and learning preferences.')}</p>
          </div>
          <button className="btn soft" onClick={setup}>
            {t('Get Started')}
            <ChevronRight />
          </button>
        </aside>
      )}
    </main>
  )
}
