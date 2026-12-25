import { useEffect, useRef, useState } from 'react'
import {
  ArrowLeft,
  BookOpen,
  BookOpenCheck,
  Bookmark,
  Check,
  ChevronDown,
  CircleAlert,
  CircleCheck,
  FileText,
  ImagePlus,
  LoaderCircle,
  NotebookPen,
  PencilLine,
  ScanText,
  ShieldCheck,
  Sparkles,
  Star,
  Trash2,
  X,
} from 'lucide-react'
import { MathText } from '../components/MathText'
import { Modal } from '../components/UI'
import {
  catalog,
  courseName,
  gradeName,
  grades,
  questionTypes,
  systemName,
  systems,
  topics,
  versionName,
  versions,
} from '../curricula'
import { aiError, approvePhotos, getAIInfo } from '../services/ai'
import { AIReview, hasUnclearText, needsClarification, photosOf, processed, roles } from './AIReview'
import { Scan } from './Scan'
import {
  mistakes,
  corrections,
  type Course,
  type Prefs,
  type Profile,
  type Question,
  type ScanResult,
  type Solution,
  type T,
  type Photo,
  type PhotoRole,
  type AnalysisResult,
} from '../types'
import './editor.css'

type EditorProps = {
  initial: Question
  profile: Profile
  t: T
  editing: boolean
  revision?: number
  scan?: ScanResult
  hasAI: boolean
  onClose: () => void
  onDraft: (q: Question) => void
  onSave: (q: Question) => Promise<void>
  onImage: (q: Question) => void
  onSolve: (q: Question, signal: AbortSignal) => Promise<Solution>
  onDiagnose: (q: Question, signal: AbortSignal) => Promise<AnalysisResult>
  onRecognize: (q: Question, signal: AbortSignal) => Promise<ScanResult>
}

type RequestKind = 'recognize' | 'solve' | 'diagnose'
const sources = [
  'Homework',
  'Classwork',
  'Quiz',
  'School Test',
  'Midterm',
  'Final Exam',
  'Mock Exam',
  'AP Practice',
  'Other',
]
export function reasonLabel(value: string, t: T) {
  return t(value)
}
export function sourceLabel(value: string, t: T) {
  return t(value)
}

const unique = (values: string[]) => Array.from(new Set(values.filter(Boolean)))
const lines = (values: string[]) => values.map((s) => s.trim()).filter(Boolean)
function CheckText({ text }: { text: string }) {
  if (!text.includes('$') && !/\\[([]/.test(text)) return null
  return (
    <div className="ed-preview">
      <MathText text={text} />
    </div>
  )
}

export function SolutionControls({
  t,
  prefs,
  changePrefs,
}: {
  t: T
  prefs: Prefs
  changePrefs: (patch: Partial<Prefs>) => void
}) {
  return (
    <>
      <label className="ed-field">
        {t('Explanation style')}
        <select
          aria-label={t('Explanation style')}
          value={prefs.mode}
          onChange={(e) => changePrefs({ mode: e.target.value as Prefs['mode'] })}
        >
          <option value="quick">{t('Quick Explanation')}</option>
          <option value="detailed">{t('Step-by-Step')}</option>
          <option value="guided">{t('Socratic Tutor')}</option>
        </select>
      </label>
      <details className="ed-preferences">
        <summary>
          {t('Explanation preferences')}
          <ChevronDown size={17} />
        </summary>
        {(
          [
            ['collapse', t('Hide answers by default')],
            ['terminology', t('Use course-specific terminology')],
            ['inScope', t('Explain within my grade level')],
            ['alternatives', t('Show alternative solutions')],
            ['prevention', t('Include prevention tips')],
          ] as const
        ).map(([key, label]) => (
          <label key={key}>
            <input
              type="checkbox"
              checked={prefs[key] ?? key !== 'alternatives'}
              onChange={(e) => changePrefs({ [key]: e.target.checked })}
            />
            {label}
          </label>
        ))}
      </details>
    </>
  )
}

export function Editor({
  initial,
  profile,
  t,
  editing,
  revision,
  scan,
  hasAI,
  onClose,
  onDraft,
  onSave,
  onImage,
  onSolve,
  onDiagnose,
  onRecognize,
}: EditorProps) {
  const [q, setQ] = useState(scan ? { ...initial, pendingRecognition: true } : initial)
  const [reading, setReading] = useState(scan)
  const [previous, setPrevious] = useState<Question>()
  const [imageEdit, setImageEdit] = useState<File | string>()
  const [photoIndex, setPhotoIndex] = useState(Math.max(0, photosOf(initial).length - 1))
  const [showOriginal, setShowOriginal] = useState(false)
  const [busy, setBusy] = useState<RequestKind | 'save' | ''>('')
  const [consent, setConsent] = useState<RequestKind>()
  const [error, setError] = useState('')
  const bodyRef = useRef<HTMLTextAreaElement>(null)
  const courseRef = useRef<HTMLSelectElement>(null)
  const reviewRef = useRef<HTMLDivElement>(null)
  const controller = useRef<AbortController | null>(null)
  const photos = photosOf(q)
  const photo = photos[photoIndex]
  const course = q.course
  const saved = [course, ...profile.courses.filter((c) => c.id !== course.id)]
  const otherCourses = systems.map((system) => ({
    system,
    items: catalog(system).filter((c) => !saved.some((s) => s.id === c.id)),
  }))
  const available = [...saved, ...otherCourses.flatMap((s) => s.items)]
  const courseLabel = (c: Course) =>
    !c.system.startsWith('china-') || c.id.startsWith('user-')
      ? courseName(c, t)
      : systemName(c.system, t) + ' · ' + courseName(c, t)
  const choices = q.pendingCourseIds
    ?.map((id) => available.find((c) => c.id === id))
    .filter((c): c is Course => !!c)
  const hasWorking = !!(q.myWork.trim() || q.myAnswer.trim())
  const hasContent = !!(
    q.title ||
    q.body ||
    hasWorking ||
    q.answer ||
    q.options.length ||
    q.diagram ||
    q.topic
  )
  const needsReview = hasUnclearText(q)
  const optional = t('Optional')
  const canUseAI = hasAI && !q.demo
  const canRead = canUseAI && getAIInfo().images
  const missingImage = photos.some((p) => !processed(p))
  const actionNames = {
    recognize: t('Read Photos'),
    diagnose: t('Analyze My Mistake'),
    solve: t('Get Solution'),
  }
  const loadingLabels = {
    recognize: t('Reading your photos…'),
    diagnose: t('Checking your reasoning…'),
    solve: t('Finding a solution…'),
    save: t('Saving…'),
  }
  useEffect(() => () => controller.current?.abort(), [])

  function update(patch: Partial<Question>, affectsAnalysis = false) {
    const next = { ...q, ...patch }
    if (affectsAnalysis && (q.solution || q.diagnosis)) next.outdated = true
    setError('')
    setQ(next)
    onDraft(next)
  }

  function updatePhotos(images: Photo[], index = photoIndex) {
    const [first, ...others] = images
    setPhotoIndex(Math.max(0, Math.min(index, images.length - 1)))
    setShowOriginal(false)
    setPrevious(undefined)
    update(
      {
        original: first?.original ?? '',
        enhanced: first?.enhanced ?? '',
        primaryRole: first?.role,
        photos: others,
      },
      true,
    )
  }
  function changeCourse(c: Course) {
    if (course.id === c.id) return update({ pendingCourseIds: undefined })
    const next = profile.courses.find((item) => item.id === c.id) ?? {
      ...c,
      grade: course.system === c.system ? course.grade : c.grade,
    }
    update(
      {
        pendingCourseIds: undefined,
        course: next,
        prefs: next.prefs ?? profile.prefs,
        type: questionTypes(next, t).includes(q.type) ? q.type : '',
      },
      true,
    )
  }

  function back() {
    if (busy) return
    if (!editing || (!revision && q === initial) || window.confirm(t('Discard your changes?'))) onClose()
  }
  function cancel() {
    controller.current?.abort()
    setBusy('')
  }
  function addImage(file?: File) {
    if (!file || busy || imageEdit || consent) return
    if (photos.length >= 5) return setError(t('Up to five photos per question.'))
    setImageEdit(file)
  }
  useEffect(() => {
    function paste(e: ClipboardEvent) {
      if (e.defaultPrevented || document.querySelector('dialog[open], .scan-overlay')) return
      const file = Array.from(e.clipboardData?.files ?? []).find((item) => item.type.startsWith('image/'))
      if (!file) return
      e.preventDefault()
      addImage(file)
    }
    function escape(e: KeyboardEvent) {
      if (
        e.defaultPrevented ||
        e.isComposing ||
        consent ||
        document.querySelector('dialog[open], .scan-overlay')
      )
        return
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 's') {
        e.preventDefault()
        if (!busy && validate()) void save(prepared())
        return
      }
      if (e.key !== 'Escape') return
      e.preventDefault()
      if (busy && busy !== 'save') cancel()
      else back()
    }
    window.addEventListener('keydown', escape)
    window.addEventListener('paste', paste)
    return () => {
      window.removeEventListener('keydown', escape)
      window.removeEventListener('paste', paste)
    }
  })

  function validate(forAI = false) {
    if (
      !q.body.trim() &&
      !q.diagram.trim() &&
      (forAI ? !photos.some((p) => p.role === 'question' || p.role === 'combined') : !photos.length)
    ) {
      setError(t('Enter the question or choose a photo that contains it.'))
      bodyRef.current?.focus()
      return false
    }
    if (forAI && q.pendingCourseIds) {
      setError(t('Choose the course first.'))
      courseRef.current?.focus()
      return false
    }
    return true
  }

  function prepared(): Question {
    const text = q.body.trim()
    const fallback = text
      ? Array.from(text.split('\n')[0]).slice(0, 64).join('')
      : courseName(course, t) + t(' · Photo question')
    return {
      ...q,
      title: q.title.trim() || fallback,
      topic: q.topic.trim(),
      options: lines(q.options),
      vocabulary: lines(q.vocabulary),
      concepts: lines(q.concepts),
      uncertain: lines(q.uncertain),
      answerSource: q.answer.trim()
        ? q.answerSource === 'image'
          ? 'image'
          : q.answerSource === 'demo'
            ? 'demo'
            : 'manual'
        : photos.some((p) => p.role === 'reference')
          ? 'image'
          : q.solution
            ? q.demo
              ? 'demo'
              : 'ai'
            : 'none',
      submission: q.submission ?? { myWork: q.myWork, myAnswer: q.myAnswer },
      updatedAt: new Date().toISOString(),
    }
  }

  async function save(next: Question) {
    setBusy('save')
    setError('')
    try {
      await onSave(next)
    } catch {
      setError(t('Save failed. Check your storage and try again.'))
    } finally {
      setBusy('')
    }
  }
  function ask(kind: RequestKind) {
    if (busy || !canUseAI || (kind !== 'recognize' && !validate(true))) return
    if (kind === 'recognize' && (!canRead || missingImage)) return
    if (kind !== 'recognize' && (needsReview || q.pendingRecognition)) {
      setError(
        needsReview
          ? t('Check every uncertain symbol and clear the review notice before using AI.')
          : t('Confirm the recognized text before requesting an analysis.'),
      )
      reviewRef.current?.scrollIntoView({ block: 'center' })
      return
    }
    setError('')
    setConsent(kind)
  }

  function applyRecognition(result: ScanResult) {
    const { courseIds, suggestedCourse, suggestedCurriculum, suggestedGrade, ...fields } = result
    const matches = available.filter((c) => courseIds.includes(c.id))
    const match = matches.length === 1 ? matches[0] : undefined
    // Only replace fields actually recovered from the photos. An added page of work
    // must not wipe out an existing question, answer, or reference.
    const found = Object.fromEntries(
      Object.entries(fields).filter(([, value]) => (Array.isArray(value) ? value.length : !!value)),
    )
    setPrevious(q)
    update(
      {
        ...found,
        pendingRecognition: true,
        uncertain: fields.uncertain,
        course: match ?? course,
        prefs: match?.prefs ?? (match && match.id !== course.id ? profile.prefs : q.prefs),
        pendingCourseIds: match ? undefined : matches.map((c) => c.id),
        answerSource: fields.answer ? 'image' : q.answerSource,
      },
      true,
    )
    setReading(result)
    requestAnimationFrame(() => reviewRef.current?.scrollIntoView({ block: 'center' }))
  }

  async function run(kind: RequestKind, includePhotos: boolean) {
    if (busy || !canUseAI) return
    setConsent(undefined)
    const request = new AbortController()
    controller.current = request
    setBusy(kind)
    try {
      if (kind === 'recognize') {
        if (!includePhotos || !canRead || missingImage) return
        const result = await onRecognize(approvePhotos(q), request.signal)
        if (!request.signal.aborted) applyRecognition(result)
        return
      }
      const record = prepared()
      const payload = includePhotos ? approvePhotos(record) : record
      const result =
        kind === 'diagnose'
          ? await onDiagnose(payload, request.signal)
          : {
              solution: await onSolve(payload, request.signal),
              diagnosis: record.outdated || needsClarification(record) ? undefined : record.diagnosis,
            }
      if (request.signal.aborted) return
      // Keep a teacher's reference and a student's original submission independent
      // of generated feedback. A new solution alone cannot validate a stale diagnosis.
      const next: Question = {
        ...record,
        ...result,
        answerSource: record.answerSource === 'none' ? 'ai' : record.answerSource,
        outdated: false,
        categoryReview: kind === 'diagnose' ? (record.mistake ? 'edited' : undefined) : record.categoryReview,
      }
      update(next)
      await save(next)
    } catch (e) {
      if (!request.signal.aborted) setError(aiError(e, t))
    } finally {
      if (controller.current === request) setBusy('')
    }
  }
  function options(values: readonly string[], selected: string) {
    return (
      <>
        <option value="">{optional}</option>
        {unique([...values, selected]).map((value) => (
          <option value={value} key={value}>
            {t(value)}
          </option>
        ))}
      </>
    )
  }
  function listInput(
    key: 'options' | 'vocabulary' | 'concepts',
    label: string,
    limit = 100,
    maxLength = 500,
  ) {
    const values = q[key]
    return (
      <div>
        <label className="ed-field">
          {label}
          <textarea
            aria-label={label}
            rows={Math.min(Math.max(values.length, 2), 8)}
            placeholder={t('One item per line')}
            value={values.join('\n')}
            onChange={(e) => {
              const list = e.currentTarget.value.split('\n')
              if (list.length > limit || list.some((v) => v.length > maxLength)) {
                setError(
                  t('Maximum lines') + ' ' + limit + ' · ' + t('Characters per line') + ' ' + maxLength,
                )
                return
              }
              update({ [key]: list }, true)
            }}
          />
        </label>
        <CheckText text={values.join('\n')} />
      </div>
    )
  }
  const heading = editing ? t('Edit Question') : photos.length ? t('Review Question') : t('New Question')
  return (
    <div
      className="ed-root"
      onDragOver={(e) => {
        if (e.dataTransfer.types.includes('Files')) e.preventDefault()
      }}
      onDrop={(e) => {
        if (e.defaultPrevented || !e.dataTransfer.files.length) return
        e.preventDefault()
        if (!document.querySelector('dialog[open], .scan-overlay')) addImage(e.dataTransfer.files[0])
      }}
    >
      <header inert={!!imageEdit} className="ed-top">
        <div className="ed-heading">
          <button className="icon-btn" aria-label={t('Back')} onClick={back} disabled={!!busy}>
            <ArrowLeft size={22} />
          </button>
          <h1>{heading}</h1>
          <button
            className="icon-btn"
            aria-label={t('Favorite')}
            disabled={!!busy}
            aria-pressed={q.favorite}
            onClick={() => update({ favorite: !q.favorite })}
          >
            <Bookmark
              color={q.favorite ? 'var(--primary)' : undefined}
              fill={q.favorite ? 'var(--primary)' : 'none'}
            />
          </button>
        </div>
      </header>
      <fieldset inert={!!imageEdit} disabled={!!busy} className="ed-body">
        {q.outdated && (
          <div className="ed-note ed-warning" role="status">
            <CircleAlert size={18} />
            {t('Your question or work has changed. The previous analysis may be outdated.')}
          </div>
        )}
        {photo && (
          <section className="ed-card ed-photo">
            <img
              src={showOriginal ? photo.original || photo.enhanced : photo.enhanced || photo.original}
              alt={t(roles[photo.role])}
            />
            <div className="ed-photo-actions">
              <div className="ed-segment">
                <button
                  aria-pressed={!!photo.original && (showOriginal || !photo.enhanced)}
                  disabled={!photo.original}
                  onClick={() => setShowOriginal(true)}
                >
                  {t('Original')}
                </button>
                <button
                  aria-pressed={!!photo.enhanced && (!showOriginal || !photo.original)}
                  disabled={!photo.enhanced}
                  onClick={() => setShowOriginal(false)}
                >
                  {t('Enhanced')}
                </button>
              </div>
              {photo.original && (
                <button className="ed-link" onClick={() => setImageEdit(photo.original)}>
                  {t('Reprocess')}
                </button>
              )}
              <button
                className="icon-btn"
                aria-label={t('Remove photo')}
                onClick={() => {
                  if (window.confirm(t('Remove this photo from the question?')))
                    updatePhotos(photos.filter((_, i) => i !== photoIndex))
                }}
              >
                <Trash2 size={18} />
              </button>
            </div>
            <div className="ed-thumbs">
              {photos.map((item, i) => (
                <button
                  key={i}
                  aria-pressed={i === photoIndex}
                  aria-label={t('Photo') + ' ' + (i + 1) + ' · ' + t(roles[item.role])}
                  onClick={() => setPhotoIndex(i)}
                >
                  <img src={item.enhanced || item.original} alt="" />
                </button>
              ))}
              {photos.length < 5 && (
                <button className="ed-add-photo" onClick={() => onImage(q)} aria-label={t('Add Photo')}>
                  <ImagePlus size={21} />
                </button>
              )}
            </div>
            <div className="ed-photo-controls">
              <label className="ed-field">
                {t('Photo role')}
                <select
                  aria-label={t('Photo role')}
                  value={photo.role}
                  onChange={(e) =>
                    updatePhotos(
                      photos.map((p, i) =>
                        i === photoIndex ? { ...p, role: e.target.value as PhotoRole } : p,
                      ),
                    )
                  }
                >
                  {Object.entries(roles).map(([key, value]) => (
                    <option value={key} key={key}>
                      {t(value)}
                    </option>
                  ))}
                </select>
              </label>
              {canRead && (
                <button className="btn soft" disabled={missingImage} onClick={() => ask('recognize')}>
                  <ScanText size={17} />
                  {actionNames.recognize}
                </button>
              )}
            </div>
            {!canUseAI && (
              <p className="ed-help ed-photo-info">
                {t('Photo recognition is off. Keep the photos or add the text below.')}
              </p>
            )}
            {canUseAI && !canRead && (
              <p className="ed-help ed-photo-info">
                {t(
                  'This model accepts text only. Type your question and work below, or choose an image model in AI Settings.',
                )}
              </p>
            )}
            {missingImage && (
              <p className="ed-help ed-photo-info" role="alert">
                {t(
                  'Reprocess the following photos before sharing images with AI. You can still save your work or analyze text only.',
                )}{' '}
                {photos
                  .map((p, i) => (!processed(p) ? '#' + (i + 1) : ''))
                  .filter(Boolean)
                  .join(', ')}
              </p>
            )}
          </section>
        )}
        <div ref={reviewRef} className="ed-review" role="status">
          {q.pendingRecognition && (
            <div className="ed-note">
              <CircleCheck size={18} />
              <div>
                {t('Check the text and your steps against the photos. Correct any errors before continuing.')}
                {reading &&
                  [reading.suggestedCurriculum, reading.suggestedCourse, reading.suggestedGrade].some(
                    Boolean,
                  ) && (
                    <strong>
                      {t('Suggested placement')} ·{' '}
                      {[reading.suggestedCurriculum, reading.suggestedCourse, reading.suggestedGrade]
                        .filter(Boolean)
                        .join(' · ')}
                    </strong>
                  )}
                <div className="ed-chips">
                  <button
                    className="btn soft"
                    disabled={needsReview}
                    onClick={() => {
                      update({ pendingRecognition: undefined })
                      setPrevious(undefined)
                      setReading(undefined)
                    }}
                  >
                    <Check size={16} />
                    {t('Confirm text')}
                  </button>
                  {previous && (
                    <button
                      className="ed-link"
                      onClick={() => {
                        if (
                          !window.confirm(
                            t('Restore the version from before recognition? This will discard later edits.'),
                          )
                        )
                          return
                        setQ(previous)
                        onDraft(previous)
                        setPrevious(undefined)
                        setReading(undefined)
                        setError('')
                      }}
                    >
                      {t('Undo recognition')}
                    </button>
                  )}
                </div>
              </div>
            </div>
          )}
          {needsReview && (
            <div className="ed-note ed-warning">
              <CircleAlert size={18} />
              <div>
                <strong>{t('Check unclear details')}</strong>
                {q.uncertain.map((item, i) => (
                  <p key={i}>
                    <MathText text={item} />
                  </p>
                ))}
                <p>
                  {t(
                    'Correct the fields below, including any [?] marks. You can also save now and check later.',
                  )}
                </p>
                {q.uncertain.length > 0 && (
                  <button className="ed-link" onClick={() => update({ uncertain: [] }, true)}>
                    <Check size={16} />
                    {t('I checked these details')}
                  </button>
                )}
              </div>
            </div>
          )}
        </div>
        <section className="ed-card">
          <div className="ed-row">
            <h2>
              <FileText size={19} />
              {t('Question')}
            </h2>
            {!photo && (
              <button className="ed-link" onClick={() => onImage(q)}>
                <ImagePlus size={17} />
                {t('Add Photo')}
              </button>
            )}
          </div>
          <input
            className="ed-title"
            aria-label={t('Title')}
            placeholder={t('Title (optional)')}
            maxLength={500}
            value={q.title}
            onChange={(e) => update({ title: e.target.value })}
          />
          <div>
            <textarea
              ref={bodyRef}
              rows={4}
              value={q.body}
              aria-label={t('Question text')}
              maxLength={20_000}
              placeholder={
                photos.length
                  ? t('Add question text or save the photo as it is.')
                  : t('Type or paste the question here…')
              }
              onChange={(e) => update({ body: e.target.value }, true)}
            />
            <CheckText text={q.body} />
          </div>
          <p className="ed-help">{t('Use $x^2$ to format math.')}</p>
          {!photos.length && (
            <p className="ed-help ed-desktop-help">
              {t('Drop a photo here or paste a screenshot. Press Ctrl+S or ⌘S to save.')}
            </p>
          )}
          <details className="ed-extra" open={!!(q.options.length || q.diagram)}>
            <summary>
              {t('Answer choices and diagrams')}
              <ChevronDown size={17} />
            </summary>
            <div className="ed-stack">
              {listInput('options', t('Answer choices'), 30, 2_000)}
              <label className="ed-field">
                {t('Diagram or table description')}
                <textarea
                  aria-label={t('Diagram or table description')}
                  value={q.diagram}
                  placeholder={optional}
                  maxLength={5_000}
                  rows={2}
                  onChange={(e) => update({ diagram: e.target.value }, true)}
                />
              </label>
            </div>
          </details>
        </section>
        <section className="ed-card">
          <h2>
            <PencilLine size={19} />
            {t('Your Attempt')}
          </h2>
          <div>
            <label className="ed-field">
              {t('My work')}
              <textarea
                aria-label={t('My work')}
                value={q.myWork}
                maxLength={20_000}
                rows={3}
                placeholder={t('Write one step per line…')}
                onChange={(e) => update({ myWork: e.target.value }, true)}
              />
            </label>
            <CheckText text={q.myWork} />
          </div>
          <div>
            <label className="ed-field">
              {t('My answer')}
              <textarea
                aria-label={t('My answer')}
                value={q.myAnswer}
                rows={2}
                maxLength={5_000}
                placeholder={t('Your answer or selected option')}
                onChange={(e) => update({ myAnswer: e.target.value }, true)}
              />
            </label>
            <CheckText text={q.myAnswer} />
          </div>
          <details
            className="ed-extra"
            open={!!q.teacherComments || (!!q.answer && q.answerSource !== 'demo')}
          >
            <summary>
              <BookOpenCheck size={17} />
              {t('Answer key')}
              <ChevronDown size={17} />
            </summary>
            <label className="ed-field">
              {t('Reference answer')}
              <textarea
                aria-label={t('Reference answer')}
                value={q.answer}
                rows={3}
                maxLength={20_000}
                placeholder={t('Enter a corrected answer or teacher’s solution…')}
                onChange={(e) =>
                  update(
                    { answer: e.target.value, answerSource: e.target.value.trim() ? 'manual' : 'none' },
                    true,
                  )
                }
              />
            </label>
            <CheckText text={q.answer} />
            <label className="ed-field">
              {t('Teacher comments')}
              <textarea
                aria-label={t('Teacher comments')}
                value={q.teacherComments ?? ''}
                rows={2}
                maxLength={5000}
                placeholder={optional}
                onChange={(e) => update({ teacherComments: e.target.value }, true)}
              />
            </label>
            <CheckText text={q.teacherComments || ''} />
            <p className="ed-help">
              {t('To attach a solution, add a photo above and choose Reference answer.')}
            </p>
          </details>
        </section>
        <section className="ed-card">
          <h2>
            <BookOpen size={19} />
            {t('Course Details')}
          </h2>
          {q.pendingCourseIds && (
            <div className="ed-stack">
              <p className="ed-help">{t('Select the course this question belongs to.')}</p>
              {!!choices?.length && (
                <div className="ed-chips">
                  {choices.map((c) => (
                    <button className="ed-pick" key={c.id} onClick={() => changeCourse(c)}>
                      {courseLabel(c)}
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}
          <div className="ed-two ed-course">
            <label className="ed-field">
              {t('Course')}
              <select
                aria-label={t('Course')}
                ref={courseRef}
                value={q.pendingCourseIds ? '' : course.id}
                onChange={(e) => {
                  const c = available.find((item) => item.id === e.target.value)
                  if (c) changeCourse(c)
                }}
              >
                {q.pendingCourseIds && (
                  <option value="" disabled>
                    {t('Choose a course')}
                  </option>
                )}
                <optgroup label={t('My courses')}>
                  {saved.map((c) => (
                    <option key={c.id} value={c.id}>
                      {courseLabel(c)}
                    </option>
                  ))}
                </optgroup>
                {otherCourses.map(
                  ({ system, items }) =>
                    !!items.length && (
                      <optgroup key={system} label={systemName(system, t)}>
                        {items.map((c) => (
                          <option value={c.id} key={c.id}>
                            {courseLabel(c)}
                          </option>
                        ))}
                      </optgroup>
                    ),
                )}
              </select>
            </label>
            <label className="ed-field">
              {t('Grade')}
              <select
                aria-label={t('Grade')}
                value={course.grade}
                onChange={(e) => update({ course: { ...course, grade: e.target.value } }, true)}
              >
                {unique([course.grade, ...grades(course.system)]).map((g) => (
                  <option value={g} key={g}>
                    {gradeName(g, t)}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <label className="ed-field">
            {t('Topic')}
            <input
              value={q.topic}
              list="ed-topics"
              maxLength={500}
              autoComplete="off"
              placeholder={t('Type or select a topic')}
              onChange={(e) => update({ topic: e.target.value }, true)}
            />
            <datalist id="ed-topics">
              {topics(course, t).map((topic) => (
                <option value={topic} key={topic} />
              ))}
            </datalist>
          </label>
          <div className="ed-two">
            <label className="ed-field">
              {t('Question type')}
              <select
                aria-label={t('Question type')}
                value={q.type}
                onChange={(e) => update({ type: e.target.value }, true)}
              >
                {options(questionTypes(course, t), q.type)}
              </select>
            </label>
            <div className="ed-field">
              {t('Difficulty')}
              <div className="ed-stars" role="group" aria-label={t('Difficulty')}>
                {[1, 2, 3, 4, 5].map((level) => (
                  <button
                    key={level}
                    aria-pressed={q.difficulty === level}
                    aria-label={t('Level') + ' ' + level}
                    onClick={() => update({ difficulty: level })}
                  >
                    <Star
                      size={21}
                      color={q.difficulty >= level ? '#d58d0f' : 'var(--muted)'}
                      fill={q.difficulty >= level ? '#FFB547' : 'none'}
                      strokeWidth={1.6}
                    />
                  </button>
                ))}
              </div>
            </div>
          </div>
          <details className="ed-extra" open={!!reading || !!q.concepts.length}>
            <summary>
              {t('Key concepts and course metadata')}
              <ChevronDown size={17} />
            </summary>
            <div className="ed-stack">
              {listInput('concepts', t('Key concepts'))}
              <div className="ed-two">
                <label className="ed-field">
                  {t('Unit or chapter')}
                  <input
                    value={q.unit}
                    maxLength={500}
                    placeholder={optional}
                    onChange={(e) => update({ unit: e.target.value }, true)}
                  />
                </label>
                <label className="ed-field">
                  {t('Original language')}
                  <input
                    value={q.originalLang}
                    maxLength={60}
                    placeholder={optional}
                    onChange={(e) => update({ originalLang: e.target.value }, true)}
                  />
                </label>
              </div>
              <label className="ed-field">
                {t('Learning objective')}
                <input
                  value={q.objective}
                  maxLength={500}
                  placeholder={optional}
                  onChange={(e) => update({ objective: e.target.value }, true)}
                />
              </label>
              {listInput('vocabulary', t('Academic vocabulary'))}
              <label className="ed-field">
                {t('Framework or textbook')}
                <select
                  aria-label={t('Framework or textbook')}
                  value={course.version}
                  onChange={(e) => update({ course: { ...course, version: e.target.value } }, true)}
                >
                  {unique([course.version, ...versions(course)]).map((v) => (
                    <option value={v} key={v}>
                      {versionName(v, t)}
                    </option>
                  ))}
                </select>
              </label>
              {course.system === 'ap' && (
                <p className="ed-help">
                  {t('AP topic suggestions are unverified. Check your course materials.')}
                </p>
              )}
            </div>
          </details>
        </section>
        <details className="ed-card ed-details">
          <summary>
            <NotebookPen size={18} />
            {t('Notes and source')}
            <ChevronDown size={18} />
          </summary>
          <div className="ed-stack">
            <label className="ed-field">
              {t('Personal notes')}
              <textarea
                aria-label={t('Personal notes')}
                value={q.note}
                rows={3}
                placeholder={optional}
                onChange={(e) => update({ note: e.target.value })}
              />
            </label>
            <label className="ed-field">
              {t('Mistake category')}
              <select
                aria-label={t('Mistake category')}
                value={q.mistake}
                onChange={(e) =>
                  update({
                    mistake: e.target.value,
                    categoryReview: e.target.value ? 'edited' : 'rejected',
                  })
                }
              >
                {options(mistakes, q.mistake)}
              </select>
            </label>
            <div className="ed-two">
              <label className="ed-field">
                {t('Source')}
                <select
                  aria-label={t('Source')}
                  value={q.source}
                  onChange={(e) => update({ source: e.target.value })}
                >
                  {options(sources, q.source)}
                </select>
              </label>
              <label className="ed-field">
                {t('Correction status')}
                <select
                  aria-label={t('Correction status')}
                  value={q.status}
                  onChange={(e) => update({ status: e.target.value as Question['status'] })}
                >
                  {corrections.map((value) => (
                    <option value={value} key={value}>
                      {t(value)}
                    </option>
                  ))}
                </select>
              </label>
            </div>
          </div>
        </details>
        {!canUseAI && (
          <p className="ed-note">
            <ShieldCheck size={18} />
            {q.demo
              ? t('This is a sample. Editing it will not generate a new analysis.')
              : t(
                  'Live AI is off. You can save photos, answers and notes, then review your work on your own.',
                )}
          </p>
        )}
      </fieldset>
      <footer inert={!!imageEdit} className="ed-bottom">
        {error && (
          <div className="ed-error" role="alert">
            <CircleAlert size={17} />
            {error}
          </div>
        )}
        <div className="ed-actions">
          {busy ? (
            <>
              {busy !== 'save' && (
                <button className="btn" onClick={cancel}>
                  <X size={16} />
                  {t('Cancel')}
                </button>
              )}
              <div className="ed-loading" role="status">
                <LoaderCircle size={18} />
                {loadingLabels[busy]}
              </div>
            </>
          ) : (
            <>
              {canUseAI && (
                <>
                  <button className="btn primary" onClick={() => ask('diagnose')}>
                    <Sparkles size={18} />
                    {actionNames.diagnose}
                  </button>
                  <button className="btn soft" onClick={() => ask('solve')}>
                    {actionNames.solve}
                  </button>
                </>
              )}
              <button
                className={canUseAI ? 'ed-link ed-wide' : 'btn primary ed-wide'}
                onClick={() => {
                  if (validate()) void save(prepared())
                }}
              >
                {!canUseAI && <Check size={18} />}
                {editing ? t('Save Changes') : q.solution ? t('Save Question') : t('Save Without Analysis')}
              </button>
            </>
          )}
        </div>
      </footer>
      {consent && (
        <Modal title={actionNames[consent]} t={t} onClose={() => setConsent(undefined)}>
          <div className="ed-stack">
            {consent === 'recognize' ? (
              <>
                <p>
                  {hasContent
                    ? t('Recognized details may replace text you entered. Check every field before saving.')
                    : t('Review the extracted text before you save or request analysis.')}
                </p>
              </>
            ) : (
              <>
                <SolutionControls
                  t={t}
                  prefs={q.prefs}
                  changePrefs={(patch) => update({ prefs: { ...q.prefs, ...patch } })}
                />
                {consent === 'diagnose' && !hasWorking && (
                  <div className="ed-note ed-warning">
                    <CircleAlert size={18} />
                    {t(
                      'There is no confirmed work yet. You will get general guidance. For personal feedback, add your steps or read the photos first.',
                    )}
                  </div>
                )}
                {q.solution && (
                  <p>
                    {q.outdated && q.diagnosis && consent === 'solve'
                      ? t('A new solution will replace the previous one and remove the outdated diagnosis.')
                      : t('A new solution will replace the previous one.')}
                  </p>
                )}
                <p>
                  {t(
                    'Confirm that the question and your work are accurate. WhyBook will save your record with the result.',
                  )}
                </p>
              </>
            )}
          </div>
          <AIReview
            q={q}
            t={t}
            recognize={consent === 'recognize'}
            cancel={() => setConsent(undefined)}
            submit={(include) => run(consent, include)}
            button={t('Agree and Continue')}
          />
        </Modal>
      )}
      {imageEdit && (
        <Scan
          mode="album"
          t={t}
          onClose={() => setImageEdit(undefined)}
          file={typeof imageEdit === 'string' ? undefined : imageEdit}
          original={typeof imageEdit === 'string' ? imageEdit : undefined}
          onConfirm={(images) => {
            setImageEdit(undefined)
            if (typeof imageEdit === 'string') {
              updatePhotos(photos.map((p, i) => (i === photoIndex ? { ...p, ...images } : p)))
            } else if (photos.length < 5) {
              updatePhotos(
                [...photos, { ...images, role: photos.length ? 'working' : 'combined' }],
                photos.length,
              )
            }
            window.scrollTo(0, 0)
          }}
        />
      )}
    </div>
  )
}
