import { asset } from '../assets'
import { useEffect, useRef, useState } from 'react'
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Blocks,
  Check,
  ChevronRight,
  CircleMinus,
  Globe2,
  GraduationCap,
  Loader2,
  Plus,
  School,
  Search,
  SlidersHorizontal,
  X,
} from 'lucide-react'
import {
  catalog,
  courseName,
  createCustom,
  gradeName,
  grades,
  systemName,
  systems,
  versionName,
  versions,
} from '../curricula'
import type { Course, Prefs, Profile, SystemId, T } from '../types'
import { translate } from '../locales'
import { useLibrary } from '../library'
import './setup.css'

type Props = {
  profile: Profile
  mode: 'onboard' | 'courses' | 'prefs'
  onClose: () => void
  onLogin: () => void
  onDone: (profile: Profile) => Promise<void>
}
type Page = 'welcome' | 'systems' | 'grades' | 'subjects' | 'prefs' | 'courses' | 'course'
const flow: Page[] = ['welcome', 'systems', 'grades', 'subjects', 'prefs']
const icons = {
  primary: BookOpen,
  middle: School,
  high: GraduationCap,
  'china-primary': BookOpen,
  'china-middle': School,
  'china-high': GraduationCap,
  ap: Globe2,
  custom: Blocks,
}

function Toggle({
  label,
  checked,
  change,
}: {
  label: string
  checked: boolean
  change: (checked: boolean) => void
}) {
  return (
    <button
      type="button"
      className="st-switch"
      role="switch"
      aria-checked={checked}
      onClick={() => change(!checked)}
    >
      {label}
      <span aria-hidden />
    </button>
  )
}

function GradePicker({
  system,
  grade,
  set,
  t,
}: {
  system: SystemId
  grade: string
  set: (value: string) => void
  t: T
}) {
  if (system === 'custom') {
    return (
      <input
        aria-label={t('Custom grade')}
        maxLength={35}
        type="text"
        value={grade === 'Other' ? '' : grade}
        onChange={(e) => set(e.target.value)}
        placeholder={t('Enter a grade (optional)')}
      />
    )
  }
  return (
    <div className="st-chips">
      {grades(system).map((value) => (
        <button type="button" key={value} aria-pressed={grade === value} onClick={() => set(value)}>
          {gradeName(value, t)}
        </button>
      ))}
    </div>
  )
}

function VersionPicker({ course, set, t }: { course: Course; set: (value: string) => void; t: T }) {
  const list = [...new Set([...versions(course), course.version])]
  return list.length === 1 ? (
    <span className="st-note">{versionName(course.version, t)}</span>
  ) : (
    <select
      value={course.version}
      aria-label={courseName(course, t) + t(' textbook')}
      onChange={(e) => set(e.target.value)}
    >
      {list.map((v) => (
        <option key={v} value={v}>
          {versionName(v, t)}
        </option>
      ))}
    </select>
  )
}

function Preferences({ t, value, set }: { t: T; value: Prefs; set: (prefs: Prefs) => void }) {
  const flags = [
    ['inScope', t('Explain within my grade level')],
    ['terminology', t('Use course-specific terminology')],
    ['alternatives', t('Show alternative solutions')],
    ['prevention', t('Include prevention tips')],
    ['exam', t('Show exam-style responses')],
    ['vocabulary', t('Highlight key concepts')],
    ['collapse', t('Hide answers by default')],
  ] as const
  return (
    <>
      <div className="st-field">
        <strong>{t('Explanation style')}</strong>
        <div className="st-chips st-modes">
          {(['quick', 'detailed', 'guided'] as const).map((mode) => (
            <button
              type="button"
              key={mode}
              onClick={() => set({ ...value, mode })}
              aria-pressed={value.mode === mode}
            >
              {
                {
                  quick: t('Quick Explanation'),
                  detailed: t('Step-by-Step'),
                  guided: t('Socratic Tutor'),
                }[mode]
              }
            </button>
          ))}
        </div>
        <span className="st-note">
          {
            {
              quick: t('Get a concise answer and the essential reasoning.'),
              detailed: t('See the approach, steps and common mistakes.'),
              guided: t('Start with hints, then reveal the solution at your pace.'),
            }[value.mode]
          }
        </span>
      </div>
      <div className="st-switches">
        {flags.map(([key, label]) => (
          <Toggle
            key={key}
            label={label}
            checked={value[key] ?? key !== 'alternatives'}
            change={(v) => set({ ...value, [key]: v })}
          />
        ))}
      </div>
    </>
  )
}

function CustomCourse({
  system,
  occupied,
  t,
  add,
}: {
  system: SystemId
  occupied: Course[]
  t: T
  add: (name: string) => void
}) {
  const [expanded, expand] = useState(system === 'custom')
  const [name, setName] = useState('')
  const trimmed = name.trim()
  const duplicate =
    !!trimmed &&
    occupied.some((c) =>
      [c.name, c.nameEn, courseName(c, t)].some((title) => title.toLowerCase() === trimmed.toLowerCase()),
    )
  if (!expanded)
    return (
      <button type="button" className="st-link" onClick={() => expand(true)}>
        <Plus size={16} />
        {t('Add a custom subject')}
      </button>
    )
  return (
    <form
      className="st-custom"
      onSubmit={(e) => {
        e.preventDefault()
        if (!trimmed || duplicate) return
        add(trimmed)
        setName('')
      }}
    >
      <input
        aria-label={t('Custom course name')}
        type="text"
        maxLength={60}
        value={name}
        placeholder={t('Course name')}
        onChange={(e) => setName(e.target.value)}
      />
      <button type="submit" className="btn" disabled={!trimmed || duplicate}>
        <Plus size={16} />
        {t('Add')}
      </button>
      {duplicate && (
        <span role="alert" className="st-note">
          {t('This name is already in the list.')}
        </span>
      )}
    </form>
  )
}

export function Setup({ profile, mode, onDone, onClose, onLogin }: Props) {
  // Stage changes locally. Nothing mutates a course snapshot on an existing question.
  const onboard = mode === 'onboard'
  const [page, setPage] = useState<Page>(onboard ? 'welcome' : mode === 'prefs' ? 'prefs' : 'courses')
  const signedIn = useLibrary((state) => !!state.user)
  const [courses, setCourses] = useState<Course[]>(onboard ? [] : profile.courses)
  const [prefs, setPrefs] = useState(profile.prefs)
  const [selected, select] = useState<SystemId[]>([])
  const [gradeMap, setGradeMap] = useState<Record<SystemId, string>>(
    () =>
      Object.fromEntries(
        systems.map((id) => [
          id,
          profile.courses.find((c) => c.system === id)?.grade ||
            catalog(id)[0]?.grade ||
            grades(id)[0] ||
            'Other',
        ]),
      ) as Record<SystemId, string>,
  )
  const [extra, setExtra] = useState<Course[]>([])
  const [pending, setPending] = useState<Course[]>([])
  const [scope, setScope] = useState('')
  const [query, setQuery] = useState('')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState(false)
  const heading = useRef<HTMLHeadingElement>(null)
  const panel = useRef<HTMLDivElement>(null)
  const scroll = useRef<HTMLDivElement>(null)
  const t = translate(profile.lang)
  const target = courses.find((c) => c.id === scope)
  const step = flow.indexOf(page) + 1
  const isAdding = mode === 'courses' && step > 0
  const forward = !['course', 'courses', 'prefs'].includes(page)

  useEffect(() => {
    const last = document.activeElement
    const previous = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.body.style.overflow = previous
      if (last instanceof HTMLElement) last.focus({ preventScroll: true })
    }
  }, [])
  useEffect(() => {
    if (scroll.current) scroll.current.scrollTop = 0
    heading.current?.focus({ preventScroll: true })
  }, [page])

  function visit(next: Page) {
    setQuery('')
    setError(false)
    setPage(next)
  }
  function goBack() {
    if (page === 'course') visit('courses')
    else if (isAdding && page === 'systems') visit('courses')
    else if (step > 1 && (onboard || isAdding)) visit(flow[step - 2])
    else onClose()
  }
  function changeCourse(changes: Partial<Course>) {
    setCourses((list) => list.map((c) => (c.id === scope ? { ...c, ...changes } : c)))
  }
  async function save(skip = false, defaults = false) {
    setSaving(true)
    setError(false)
    const active = onboard
      ? selected.length === 1
        ? selected[0]
        : 'all'
      : courses.some((c) => c.system === profile.active)
        ? profile.active
        : 'all'
    try {
      await onDone(
        skip
          ? { ...profile, ready: true }
          : {
              ...profile,
              courses: defaults ? courses.map(({ prefs: _, ...course }) => course) : courses,
              active,
              prefs: defaults ? profile.prefs : prefs,
              ready: onboard || profile.ready,
            },
      )
    } catch {
      setError(true)
      setSaving(false)
    }
  }

  // The subject picker doubles as an additive picker in the management screen.
  const chosen = onboard ? courses : pending
  const setChosen = onboard ? setCourses : setPending
  const gradeFor = (id: SystemId) => gradeMap[id].trim() || 'Other'
  const missing = selected.filter((id) => !chosen.some((c) => c.system === id))
  const invalid =
    (page === 'systems' && !selected.length) ||
    (page === 'subjects' && !!missing.length) ||
    (page === 'courses' && !courses.length)
  function proceed() {
    if (saving || invalid) return
    if (page === 'subjects') {
      if (onboard) {
        setScope('')
        visit('prefs')
      } else {
        setCourses([...courses, ...pending])
        visit('courses')
      }
    } else if (page === 'course') visit('courses')
    else if (forward) visit(flow[step])
    else void save()
  }

  function subjectList(id: SystemId) {
    const list = [...catalog(id), ...extra.filter((c) => c.system === id)]
    const current = onboard ? [] : courses.filter((c) => c.system === id)
    const needle = query.trim().toLowerCase()
    const matches = list.filter((c) =>
      [c.name, c.nameEn, courseName(c, t), systemName(id, t)].some((name) =>
        name.toLowerCase().includes(needle),
      ),
    )
    return (
      <div className="st-field" key={id}>
        <strong>
          {systemName(id, t)} <small>{gradeName(gradeFor(id), t)}</small>
        </strong>
        {id === 'ap' && (
          <span className="st-note">
            {t('Topics are learning guides. Official AP framework labels are unverified.')}
          </span>
        )}
        {matches.length > 0 && (
          <div className={'st-list' + (id === 'ap' ? ' st-wide' : '')}>
            {matches.map((c) => {
              const active = chosen.find((a) => a.id === c.id)
              const existing = current.some((a) => a.id === c.id)
              return (
                <div key={c.id} className={'st-item' + (active ? ' st-chosen' : '')}>
                  <button
                    type="button"
                    aria-pressed={!!active}
                    disabled={existing}
                    onClick={() =>
                      setChosen(
                        active
                          ? chosen.filter((a) => a.id !== c.id)
                          : [...chosen, { ...c, grade: gradeFor(id) }],
                      )
                    }
                  >
                    <span>{id === 'ap' ? c.nameEn : courseName(c, t)}</span>
                    {existing ? (
                      <small>{t('Added')}</small>
                    ) : (
                      <span aria-hidden className="st-check">
                        {active && <Check size={14} strokeWidth={3} />}
                      </span>
                    )}
                  </button>
                  {active && versions(active).length > 1 && (
                    <div className="st-version">
                      <VersionPicker
                        course={active}
                        t={t}
                        set={(version) =>
                          setChosen(chosen.map((a) => (a.id === c.id ? { ...a, version } : a)))
                        }
                      />
                    </div>
                  )}
                </div>
              )
            })}
          </div>
        )}
        {needle && !matches.length && <span className="st-note">{t('No matching courses.')}</span>}
        <CustomCourse
          system={id}
          t={t}
          occupied={[...list, ...current]}
          add={(name) => {
            const c = createCustom(id, name, gradeFor(id))
            setExtra([...extra, c])
            setChosen([...chosen, c])
            setQuery('')
          }}
        />
      </div>
    )
  }

  const titles: Record<Page, [string, string]> = {
    welcome: [
      t('Every mistake has a why.'),
      t('Discover where you went wrong and learn how to get it right.'),
    ],
    systems: [t('Select Your Curriculum'), t('Choose as many as you need. You can add more later.')],
    grades: [t('Select Your Grade'), t('Choose a grade for each curriculum.')],
    subjects: [t('Choose Your Courses'), t('Choose at least one course from each curriculum.')],
    prefs: [
      onboard ? t('Personalize Your Learning') : t('AI preferences'),
      t('Choose how you want to learn. You can update these settings anytime.'),
    ],
    courses: [
      t('Manage courses'),
      t(
        'Select a course to edit its grade, textbook or AI settings. Saved questions keep their original settings.',
      ),
    ],
    course: [target ? courseName(target, t) : '', target ? systemName(target.system, t) : ''],
  }
  const [title, subtitle] = titles[page]
  const canBack = page === 'course' || isAdding || (onboard && page !== 'welcome')
  const primaryText =
    page === 'welcome'
      ? t('Get Started')
      : page === 'prefs' && onboard
        ? t('Finish setup')
        : page === 'course'
          ? t('Done')
          : page === 'subjects' && isAdding
            ? t('Add selected')
            : forward
              ? t('Continue')
              : t('Save')
  const progress = onboard ? (step - 1) / 4 : isAdding ? (step - 1) / 3 : 0

  return (
    <div
      className="st-backdrop"
      onClick={(e) => {
        if (!saving && e.target === e.currentTarget) onClose()
      }}
    >
      <div
        className={'st-box' + (page === 'welcome' ? ' st-start' : '')}
        role="dialog"
        aria-modal="true"
        aria-labelledby="st-title"
        ref={panel}
        onKeyDown={(e) => {
          if (e.key === 'Escape' && !saving) {
            e.stopPropagation()
            goBack()
          }
          if (e.key === 'Tab') {
            const controls = panel.current?.querySelectorAll<HTMLElement>(
              'button:enabled, input:enabled, select:enabled',
            )
            if (!controls?.length) return
            const first = controls[0],
              last = controls[controls.length - 1]
            if (e.shiftKey && (e.target === first || e.target === heading.current)) {
              e.preventDefault()
              last.focus()
            } else if (!e.shiftKey && e.target === last) {
              e.preventDefault()
              first.focus()
            }
          }
        }}
      >
        <header className="st-head">
          {canBack ? (
            <button
              type="button"
              className="icon-btn"
              aria-label={t('Back')}
              disabled={saving}
              onClick={goBack}
            >
              <ArrowLeft size={20} />
            </button>
          ) : page === 'welcome' ? (
            <span />
          ) : (
            <span className="st-mark">
              <SlidersHorizontal size={19} />
            </span>
          )}
          {progress ? (
            <div className="st-progress">
              <div>
                <i style={{ width: progress * 100 + '%' }} />
              </div>
              <small>
                {step - 1} / {onboard ? 4 : 3}
              </small>
            </div>
          ) : page === 'welcome' ? (
            <div className="st-brand">
              <img src={asset('/logo.svg?wb=w')} alt="" width={40} height={40} />
              {t('WhyBook')}
            </div>
          ) : (
            <span />
          )}
          <button
            type="button"
            className="icon-btn"
            disabled={saving}
            aria-label={t('Close')}
            onClick={onClose}
          >
            <X size={20} />
          </button>
        </header>
        <div className="st-content" ref={scroll}>
          <div className={'st-body st-' + page} key={page}>
            <div className="st-intro">
              {page === 'welcome' && (
                <div className="st-illustration">
                  <img src={asset('/notebook.webp')} alt="" />
                </div>
              )}
              <h2 ref={heading} tabIndex={-1} id="st-title">
                {title}
              </h2>
              <p>{subtitle}</p>
            </div>
            {page === 'systems' && (
              <div className="st-options">
                {systems.map((id) => {
                  const Icon = icons[id]
                  const checked = selected.includes(id)
                  return (
                    <button
                      type="button"
                      key={id}
                      className="st-option"
                      aria-pressed={checked}
                      onClick={() => {
                        select(checked ? selected.filter((v) => v !== id) : [...selected, id])
                        if (checked) setChosen(chosen.filter((c) => c.system !== id))
                      }}
                    >
                      <span className="st-mark">
                        <Icon size={20} />
                      </span>
                      {systemName(id, t)}
                      <span aria-hidden className="st-check">
                        {checked && <Check size={14} strokeWidth={3} />}
                      </span>
                    </button>
                  )
                })}
              </div>
            )}
            {page === 'grades' &&
              selected.map((id) => (
                <div key={id} className="st-field">
                  <strong>{systemName(id, t)}</strong>
                  <GradePicker
                    system={id}
                    t={t}
                    grade={gradeMap[id]}
                    set={(grade) => {
                      setGradeMap({ ...gradeMap, [id]: grade })
                      setChosen(
                        chosen.map((c) => (c.system === id ? { ...c, grade: grade.trim() || 'Other' } : c)),
                      )
                    }}
                  />
                </div>
              ))}
            {page === 'subjects' && (
              <>
                <div className="st-search">
                  <Search size={18} />
                  <input
                    aria-label={t('Search courses')}
                    type="search"
                    value={query}
                    placeholder={t('Search subjects or courses')}
                    onChange={(e) => setQuery(e.target.value)}
                  />
                </div>
                {selected.map(subjectList)}
              </>
            )}
            {page === 'courses' && (
              <div className="st-options">
                {courses.map((c) => (
                  <div className="st-row" key={c.id}>
                    <button
                      className="st-course-btn"
                      type="button"
                      onClick={() => {
                        setScope(c.id)
                        visit('course')
                      }}
                    >
                      <span>
                        <strong>{courseName(c, t)}</strong>
                        <small>
                          {[systemName(c.system, t), gradeName(c.grade, t), versionName(c.version, t)].join(
                            ' · ',
                          )}
                        </small>
                      </span>
                      <ChevronRight size={18} />
                    </button>
                    <button
                      type="button"
                      className="icon-btn"
                      aria-label={t('Remove ') + courseName(c, t)}
                      disabled={courses.length <= 1}
                      onClick={() => setCourses(courses.filter((a) => a.id !== c.id))}
                    >
                      <CircleMinus size={18} />
                    </button>
                  </div>
                ))}
                <button
                  type="button"
                  className="st-add"
                  onClick={() => {
                    select([])
                    setPending([])
                    setExtra([])
                    visit('systems')
                  }}
                >
                  <Plus size={18} />
                  {t('Add courses')}
                </button>
                {courses.length <= 1 && <span className="st-note">{t('Keep at least one course.')}</span>}
              </div>
            )}
            {page === 'course' && target && (
              <>
                <div className="st-field">
                  <strong>{t('Grade')}</strong>
                  <GradePicker
                    system={target.system}
                    grade={target.grade}
                    t={t}
                    set={(grade) => changeCourse({ grade: grade || 'Other' })}
                  />
                </div>
                <label className="st-field">
                  <strong>{t('Textbook or framework')}</strong>
                  <VersionPicker course={target} t={t} set={(version) => changeCourse({ version })} />
                </label>
              </>
            )}
            {page === 'prefs' && courses.length > 0 && (
              <label className="st-field">
                <strong>{t('Apply to')}</strong>
                <select value={scope} onChange={(e) => setScope(e.target.value)}>
                  <option value="">{t('Default preferences')}</option>
                  {courses.map((c) => (
                    <option key={c.id} value={c.id}>
                      {courseName(c, t)} · {gradeName(c.grade, t)}
                    </option>
                  ))}
                </select>
              </label>
            )}
            {(page === 'course' || page === 'prefs') && (
              <>
                {target && (
                  <div className="st-switches">
                    <Toggle
                      label={t('Customize AI for this course')}
                      checked={!!target.prefs}
                      change={(v) => changeCourse({ prefs: v ? { ...prefs } : undefined })}
                    />
                  </div>
                )}
                {target && !target.prefs ? (
                  <span className="st-note">{t('This course follows your default preferences.')}</span>
                ) : (
                  <>
                    <Preferences
                      t={t}
                      value={target?.prefs ?? prefs}
                      set={(next) => (target ? changeCourse({ prefs: next }) : setPrefs(next))}
                    />
                    {!target && (
                      <Toggle
                        label={t('Enable enhanced contrast')}
                        checked={prefs.contrast}
                        change={(contrast) => setPrefs({ ...prefs, contrast })}
                      />
                    )}
                  </>
                )}
              </>
            )}
          </div>
        </div>
        <footer className="st-foot">
          {error && (
            <span role="alert" className="st-error">
              {t('Could not save. Check available storage and retry.')}
            </span>
          )}
          <div>
            {page === 'prefs' && onboard && (
              <button
                type="button"
                className="st-link"
                disabled={saving}
                onClick={() => void save(false, true)}
              >
                {t('Use defaults')}
              </button>
            )}
            {page === 'subjects' && (
              <span className="st-note" aria-live="polite">
                {chosen.length + t(' selected')}
              </span>
            )}
            <button type="button" className="btn primary" disabled={saving || invalid} onClick={proceed}>
              {saving && <Loader2 className="st-spin" size={17} />}
              {primaryText}
              {forward && <ArrowRight size={17} />}
            </button>
            {page === 'welcome' && (
              <>
                <button type="button" className="btn soft" disabled={saving} onClick={() => void save(true)}>
                  {signedIn ? t('Keep my settings') : t('Continue as Guest')}
                </button>
                {!signedIn && (
                  <button type="button" className="st-link" disabled={saving} onClick={onLogin}>
                    {t('Sign In')}
                  </button>
                )}
              </>
            )}
          </div>
        </footer>
      </div>
    </div>
  )
}
