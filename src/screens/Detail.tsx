import { useEffect, useRef, useState } from 'react'
import type { PointerEvent } from 'react'
import {
  ChevronLeft,
  Bookmark,
  BookOpenCheck,
  BookText,
  ChevronDown,
  CircleAlert,
  Copy,
  Eye,
  EyeOff,
  FileText,
  Check,
  CircleCheck,
  CircleHelp,
  History,
  CircleMinus,
  RotateCw,
  Lightbulb,
  LoaderCircle,
  Maximize2,
  Minus,
  NotebookPen,
  PenLine,
  Plus,
  RotateCcw,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react'
import { MathText } from '../components/MathText'
import { Modal, dateText } from '../components/UI'
import { courseName, curriculumInfo, gradeName, systemName, typeName } from '../curricula'
import { aiError, approvePhotos } from '../services/ai'
import {
  AIReview,
  generatedAnswer,
  hasUnclearText,
  needsClarification,
  photosOf as pictures,
} from './AIReview'
import {
  mistakes,
  corrections,
  type AnalysisResult,
  type Diagnosis,
  type PhotoRole,
  type Question,
  type Solution,
  type T,
} from '../types'
import { uid, now } from '../library'
import { SolutionControls, sourceLabel } from './Editor'
import './detail.css'

type Props = {
  q: Question
  t: T
  back: () => void
  edit: () => void
  remove: () => void
  star: () => void
  hasAI: boolean
  notify: (message: string) => void
  onDiagnose: (q: Question, signal: AbortSignal) => Promise<AnalysisResult>
  onSolve: (q: Question, signal: AbortSignal) => Promise<Solution>
  save: (q: Question) => Promise<void>
}

type Point = { x: number; y: number }
const home = { x: 0, y: 0, scale: 1 }
const distance = ([a, b]: Point[]) => Math.hypot(a.x - b.x, a.y - b.y)

function ImageViewer({ src, label, close, t }: { src: string; label: string; close: () => void; t: T }) {
  const dialog = useRef<HTMLDialogElement>(null)
  const area = useRef<HTMLDivElement>(null)
  const pointers = useRef(new Map<number, Point>())
  const [transform, setTransform] = useState(home)
  useEffect(() => {
    const el = dialog.current!
    el.showModal()
    return () => el.close()
  }, [])
  const adjust = (factor: number, dx = 0, dy = 0) => {
    const stage = area.current!
    setTransform((previous) => {
      const scale = Math.min(6, Math.max(1, previous.scale * factor))
      const constrain = (value: number, extent: number) => {
        const limit = ((scale - 1) * extent) / 2
        return Math.min(limit, Math.max(-limit, value))
      }
      return {
        scale,
        x: constrain((previous.x * scale) / previous.scale + dx, stage.clientWidth),
        y: constrain((previous.y * scale) / previous.scale + dy, stage.clientHeight),
      }
    })
  }
  const move = (event: PointerEvent<HTMLDivElement>) => {
    const points = pointers.current
    const old = points.get(event.pointerId)
    if (!old) return
    const before = [...points.values()]
    points.set(event.pointerId, { x: event.clientX, y: event.clientY })
    if (points.size === 1) adjust(1, event.clientX - old.x, event.clientY - old.y)
    else if (points.size === 2) adjust(distance([...points.values()]) / Math.max(1, distance(before)))
  }
  return (
    <dialog className="dt-viewer" ref={dialog} aria-label={label} onCancel={close}>
      <header>
        <span>{label}</span>
        <button className="icon-btn" onClick={close} aria-label={t('Close')}>
          <X />
        </button>
      </header>
      <div
        className="dt-stage"
        ref={area}
        onDoubleClick={() => (transform.scale > 1 ? setTransform(home) : adjust(2))}
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId)
          pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY })
        }}
        onPointerMove={move}
        onLostPointerCapture={(e) => pointers.current.delete(e.pointerId)}
      >
        <img
          src={src}
          alt={label}
          draggable={false}
          style={{
            transform:
              'translate(' + transform.x + 'px,' + transform.y + 'px) scale(' + transform.scale + ')',
          }}
        />
      </div>
      <footer>
        <button
          className="icon-btn"
          disabled={transform.scale <= 1}
          onClick={() => adjust(1 / 1.5)}
          aria-label={t('Zoom out')}
        >
          <Minus />
        </button>
        <button className="dt-reset" onClick={() => setTransform(home)} aria-label={t('Reset zoom')}>
          <RotateCcw size={16} />
          {Math.round(100 * transform.scale)}%
        </button>
        <button
          className="icon-btn"
          disabled={transform.scale >= 6}
          onClick={() => adjust(1.5)}
          aria-label={t('Zoom in')}
        >
          <Plus />
        </button>
      </footer>
    </dialog>
  )
}

function Photo({ src, label, t }: { src: string; label: string; t: T }) {
  const [open, toggle] = useState(false)
  return (
    <>
      <button
        className="dt-photo"
        onClick={() => toggle(true)}
        aria-label={t('View full screen') + ' · ' + label}
      >
        <img alt={label} src={src} />
        <span>
          <Maximize2 size={16} />
        </span>
      </button>
      {open && <ImageViewer src={src} label={label} t={t} close={() => toggle(false)} />}
    </>
  )
}

async function copyText(value: string) {
  try {
    await navigator.clipboard.writeText(value)
  } catch {
    const area = document.createElement('textarea')
    area.value = value
    area.style.cssText = 'position:fixed;inset:0;opacity:0'
    area.readOnly = true
    document.body.append(area)
    try {
      area.select()
      if (!document.execCommand('copy')) throw Error('Copy unavailable')
    } finally {
      area.remove()
    }
  }
}

function RecordDetails({ q, t }: Pick<Props, 'q' | 't'>) {
  const info = curriculumInfo(q.course, t)
  const ap = q.course.system === 'ap'
  const original = new Map([
    ['zh', t('Chinese')],
    ['en', t('English')],
    ['mixed', t('Mixed')],
    ['other', t('Other')],
  ])
  const pairs = [
    [t('Title'), q.title],
    [t('Curriculum'), systemName(q.course.system, t)],
    [t('Course'), courseName(q.course, t)],
    [t('Difficulty'), String(q.difficulty) + '/5'],
    [t('Grade'), gradeName(q.course.grade, t)],
    [ap ? t('Framework') : t('Textbook'), info.version],
    [ap ? t('Unit') : t('Chapter'), q.unit],
    [t('Topic'), q.topic],
    [t('Objective'), q.objective],
    [t('Type'), typeName(q.type, t)],
    [t('Language'), original.get(q.originalLang) || q.originalLang],
    [t('Source'), sourceLabel(q.source, t)],
    [t('Added'), dateText(q.createdAt, t)],
    [t('Updated'), dateText(q.updatedAt, t)],
  ]
  return (
    <details className="panel dt-card dt-archive">
      <summary>
        <FileText size={18} />
        {t('Record details')}
        <ChevronDown size={17} />
      </summary>
      <dl>
        {pairs
          .filter(([, value]) => value)
          .map(([key, value]) => (
            <div key={key}>
              <dt>{key}</dt>
              <dd>
                <MathText text={value} />
              </dd>
            </div>
          ))}
        <div>
          <dt>{t('Reference')}</dt>
          <dd>
            {info.source.startsWith('https://') ? (
              <a href={info.source} rel="noopener noreferrer" target="_blank">
                {t('AP Central course overview')}
              </a>
            ) : (
              info.source
            )}
          </dd>
        </div>
      </dl>
      {ap && (
        <p className="dt-muted">
          {t(
            'These general topics have not been verified against an official framework. WhyBook is independent of College Board.',
          )}
        </p>
      )}
    </details>
  )
}

function SolutionBody({
  solution: s,
  t,
  showConcepts,
  takeaway,
}: {
  solution: Solution
  t: T
  showConcepts: boolean
  takeaway?: string
}) {
  return (
    <div className="dt-solution">
      {[
        [t('Analysis'), s.analysis],
        [t('Key concepts'), showConcepts ? s.concepts : ''],
        [t('Approach'), s.approach],
      ]
        .filter(([, value]) => value)
        .map(([key, value]) => (
          <div key={key}>
            <h4>{key}</h4>
            <MathText text={value} />
          </div>
        ))}
      {s.steps.length > 0 && (
        <div>
          <h4>{t('Step by step')}</h4>
          <ol>
            {s.steps.map((item, i) => (
              <li key={i}>
                <span>{i + 1}</span>
                <div>
                  <MathText text={item} />
                </div>
              </li>
            ))}
          </ol>
        </div>
      )}
      {s.mistakes && (
        <div className="dt-warning">
          <h4>{t('Common mistakes')}</h4>
          <MathText text={s.mistakes} />
        </div>
      )}
      {s.summary && s.summary !== takeaway && (
        <div>
          <h4>{t('Summary')}</h4>
          <MathText text={s.summary} />
        </div>
      )}
    </div>
  )
}

type Core = Pick<Props, 'q' | 't'>
type DialogProps = Core & Pick<Props, 'save' | 'notify'> & { close: () => void }
type Panel = 'retry' | 'note' | 'generate' | 'solve'
type Update = (patch: Partial<Question>, message: string) => Promise<void>
function Gallery({ q, t, roles, retry = false }: Core & { roles: PhotoRole[]; retry?: boolean }) {
  const [raw, original] = useState(false)
  const images = pictures(q).filter((img) => roles.includes(img.role))
  if (!images.length) return null
  const labels = {
    combined: t('Combined photo'),
    question: t('Question photo'),
    working: t('Working'),
    reference: t('Reference answer'),
    answer: t('Student answer'),
  }
  return (
    <div className="dt-images">
      {images.some((img) => img.original && img.enhanced && img.original !== img.enhanced) && (
        <div className="dt-choice">
          <button aria-pressed={raw} onClick={() => original(true)}>
            {t('Original')}
          </button>
          <button aria-pressed={!raw} onClick={() => original(false)}>
            {t('Enhanced')}
          </button>
        </div>
      )}
      {images.map((img, i) => {
        const photo = (
          <Photo
            src={raw ? img.original || img.enhanced : img.enhanced || img.original}
            t={t}
            label={labels[img.role]}
          />
        )
        return retry && img.role === 'combined' ? (
          <details key={i}>
            <summary>
              {t('View photo that may contain work or answers')}
              <ChevronDown size={16} />
            </summary>
            {photo}
          </details>
        ) : (
          <div key={i}>
            {(images.length > 1 || !['combined', 'question'].includes(img.role)) && (
              <small>{labels[img.role]}</small>
            )}
            {photo}
          </div>
        )
      })}
    </div>
  )
}

function QuestionText({ q, t, retry = false }: Core & { retry?: boolean }) {
  return (
    <>
      <div className="dt-body">
        <MathText text={q.body || q.title || courseName(q.course, t)} />
        {q.options.map((text, i) => (
          <div className="dt-option" key={i}>
            <MathText text={text} />
          </div>
        ))}
        {q.diagram && (
          <div className="dt-diagram">
            <MathText text={q.diagram} />
          </div>
        )}
      </div>
      <Gallery q={q} t={t} roles={['combined', 'question']} retry={retry} />
      {q.uncertain.length > 0 && (
        <div className="dt-warning">
          <h4>
            <CircleAlert size={16} />
            {t('Check these details')}
          </h4>
          <MathText text={q.uncertain.join('\n')} />
        </div>
      )}
    </>
  )
}

function YourWork({ q, t, d }: Core & { d?: Diagnosis }) {
  const [active, set] = useState<number>()
  const steps = d?.steps || []
  const states = {
    correct: [Check, t('Correct')],
    incorrect: [X, t('Incorrect')],
    uncertain: [CircleHelp, t('Uncertain')],
    unknown: [CircleMinus, t('Not evaluated')],
  } as const
  if (
    !steps.length &&
    !q.myWork &&
    !q.myAnswer &&
    !pictures(q).some((img) => img.role === 'working' || img.role === 'answer')
  )
    return null
  return (
    <section className="dt-paper">
      <h2>{t('Your Work')}</h2>
      {steps.map((step) => {
        const [Icon, label] = states[step.status]
        const first = step.stepNumber === d?.firstIncorrectStep
        const expanded = active === step.stepNumber
        const badge = first ? t('First incorrect step') : label
        return (
          <div key={step.stepNumber} className={'dt-step ' + step.status + (first ? ' first' : '')}>
            <button aria-expanded={expanded} onClick={() => set(expanded ? undefined : step.stepNumber)}>
              <span className="dt-sr">
                {t('Step')} {step.stepNumber}
              </span>
              <MathText text={step.content} />
              <span className="dt-mark" title={badge}>
                <Icon size={21} />
                <span className="dt-sr">{badge}</span>
              </span>
            </button>
            {expanded && (
              <div className="dt-feedback">
                <b>
                  {t('Step')} {step.stepNumber} · {badge}
                </b>
                <MathText text={step.feedback} />
              </div>
            )}
          </div>
        )
      })}
      {steps.length === 0 && <MathText text={[q.myWork, q.myAnswer].filter(Boolean).join('\n')} />}
      <Gallery q={q} t={t} roles={['working', 'answer']} />
    </section>
  )
}

function Category({ q, t, update, busy }: Core & { update: Update; busy: boolean }) {
  const suggested = q.diagnosis?.mistakeCategory
  const [editing, edit] = useState(false)
  const [value, set] = useState(q.mistake || (!q.categoryReview && suggested) || '')
  const apply = async (mistake: string, categoryReview: Question['categoryReview']) => {
    await update(
      { mistake, categoryReview },
      categoryReview === 'rejected' ? t('Suggestion dismissed') : t('Category saved'),
    )
    edit(false)
  }
  return (
    <div className="dt-category">
      <div className="dt-head">
        <h4>{t('Mistake category')}</h4>
        {!editing && (
          <button
            className="link"
            disabled={busy}
            onClick={() => {
              set(q.mistake || (!q.categoryReview && suggested) || '')
              edit(true)
            }}
          >
            {t('Edit category')}
          </button>
        )}
      </div>
      {editing ? (
        <div className="stack">
          <select aria-label={t('Mistake category')} value={value} onChange={(e) => set(e.target.value)}>
            <option value="">{t('No category')}</option>
            {mistakes.map((m) => (
              <option key={m} value={m}>
                {t(m)}
              </option>
            ))}
          </select>
          <div className="dt-buttons">
            <button className="btn" disabled={busy} onClick={() => edit(false)}>
              {t('Cancel')}
            </button>
            <button className="btn primary" disabled={busy} onClick={() => apply(value, 'edited')}>
              {t('Save category')}
            </button>
          </div>
        </div>
      ) : (
        <>
          {(q.mistake || (suggested && !q.categoryReview)) && <div>{q.mistake || suggested}</div>}
          {suggested && !q.categoryReview && (
            <div className="dt-buttons">
              <button className="btn" disabled={busy} onClick={() => apply('', 'rejected')}>
                {t('Reject')}
              </button>
              <button className="btn soft" disabled={busy} onClick={() => apply(suggested, 'accepted')}>
                <Check />
                {t('Confirm category')}
              </button>
            </div>
          )}
          {q.categoryReview === 'rejected' && <small>{t('Suggestion dismissed')}</small>}
        </>
      )}
    </div>
  )
}

function Answer({ q, t, d, edit }: Core & Pick<Props, 'edit'> & { d?: Diagnosis }) {
  const s = q.solution
  const generated = generatedAnswer(q)
  const answer = needsClarification(q) ? '' : generated || q.answer
  const reference =
    q.answer && q.answer !== answer && (q.answerSource === 'manual' || q.answerSource === 'image')
  const states = {
    mistake_identified: t('Mistake Detected'),
    correct: t('Correct Reasoning'),
    possible_mistake: t('Possible Mistake'),
    insufficient_evidence: t('More Work Needed'),
    recognition_uncertain: t('Check Recognition'),
    incomplete_question: t('Incomplete Question'),
  }
  const explanations = {
    mistake_identified: t('Review the highlighted step in your work.'),
    correct: t('Your solution is correct.'),
    possible_mistake: t('This is a possible explanation. Add your steps to check it.'),
    insufficient_evidence: t('Add your work so the reasoning can be checked.'),
    recognition_uncertain: t('Please verify the unclear symbols before continuing.'),
    incomplete_question: t('Add the missing parts of the question to continue.'),
  }
  const uncertain = d && !['mistake_identified', 'correct'].includes(d.analysisStatus)
  const description =
    d && needsClarification(q)
      ? d.howToFix || explanations[d.analysisStatus]
      : d?.evidence || d?.whyItHappened || (d ? explanations[d.analysisStatus] : s?.analysis)
  return (
    <>
      <div className={'dt-diagnosis-head' + (uncertain ? ' dt-caution' : '')}>
        <span>{uncertain ? <CircleAlert /> : d || s ? <Sparkles /> : <BookOpenCheck />}</span>
        <h2>{d ? states[d.analysisStatus] : s ? t('AI Solution') : t('Reference Answer')}</h2>
      </div>
      {d?.mistakeTitle && d.analysisStatus !== 'correct' && (
        <h3 className="dt-diagnosis-title">
          <MathText text={d.mistakeTitle} />
        </h3>
      )}
      {description && (
        <div className="dt-reason-text">
          <MathText text={description} />
        </div>
      )}
      {uncertain && (
        <button className="link dt-link" onClick={edit}>
          <PenLine />
          {t('Review question and working')}
        </button>
      )}
      {answer && (
        <div className="dt-correct">
          <h4>
            <CircleCheck size={21} />
            {generated ? t('Correct Answer') : t('Reference Answer')}
          </h4>
          <MathText text={answer} />
        </div>
      )}
      {reference && (
        <div>
          <h4>{t('Your reference')}</h4>
          <MathText text={q.answer} />
        </div>
      )}
      {q.teacherComments && (
        <div>
          <h4>{t('Teacher comments')}</h4>
          <MathText text={q.teacherComments} />
        </div>
      )}
      <Gallery q={q} t={t} roles={['reference']} />
    </>
  )
}

function Reasoning({ q, t, d }: Core & { d?: Diagnosis }) {
  const s = q.solution
  const concepts = Array.from(new Set([...(d?.keyConcepts || []), ...q.concepts]))
  return (
    <details className="panel dt-card dt-archive">
      <summary>
        <Lightbulb size={19} />
        {d?.analysisStatus === 'mistake_identified' ? t('How to Fix It') : t('Step-by-Step Solution')}
        <ChevronDown size={18} />
      </summary>
      <div className="dt-solution">
        {d?.firstIncorrectStep != null && (
          <div>
            <h4>
              {t('First incorrect step')} · {d.firstIncorrectStep}
            </h4>
            <MathText text={d.evidence} />
          </div>
        )}
        {d?.whyItHappened && (
          <div>
            <h4>{d.analysisStatus === 'mistake_identified' ? t('Why It Happened') : t('Reasoning')} </h4>
            <MathText text={d.whyItHappened} />
          </div>
        )}
        {d?.howToFix && (
          <div>
            <h4>{d.analysisStatus === 'mistake_identified' ? t('How to Fix It') : t('Next step')}</h4>
            <MathText text={d.howToFix} />
          </div>
        )}
        {q.prefs.prevention !== false && d?.takeaway && (
          <div className="dt-exam">
            <h4>{t('Remember Next Time')}</h4>
            <MathText text={d.takeaway} />
          </div>
        )}
        {q.prefs.vocabulary && concepts.length > 0 && (
          <div>
            <h4>{t('Key concepts')}</h4>
            <div className="dt-terms">
              {concepts.map((term) => (
                <span key={term}>
                  <MathText text={term} />
                </span>
              ))}
            </div>
          </div>
        )}
        {s && (
          <SolutionBody
            solution={s}
            t={t}
            showConcepts={q.prefs.vocabulary && !concepts.length}
            takeaway={d?.takeaway}
          />
        )}
        {q.prefs.alternatives && !!s?.alternatives?.length && (
          <div>
            <h4>{t('Alternative solutions')}</h4>
            {s.alternatives.map((text, index) => (
              <MathText text={text} key={index} />
            ))}
          </div>
        )}
        {q.prefs.prevention !== false && !!s?.checklist?.length && (
          <div className="dt-exam">
            <h4>{t('Next Time Checklist')}</h4>
            {s.checklist.map((text, index) => (
              <div className="dt-checkpoint" key={index}>
                <Check size={18} aria-hidden />
                <MathText text={text} />
              </div>
            ))}
          </div>
        )}
        {q.prefs.exam && s?.examAnswer && (
          <div className="dt-exam">
            <h4>{t('Exam-style response')}</h4>
            <MathText text={s.examAnswer} />
            {q.course.system === 'ap' && (
              <p className="dt-muted">{t('Practice guidance only. Official scoring criteria may differ.')}</p>
            )}
          </div>
        )}
      </div>
    </details>
  )
}

function RetryDialog({ q, t, save, close, notify }: DialogProps) {
  const [myWork, work] = useState('')
  const [myAnswer, answer] = useState('')
  const [corrected, mark] = useState(false)
  const [busy, set] = useState(false)
  const [error, fail] = useState(false)
  const hasEntry = !!(myWork.trim() || myAnswer.trim())
  const reference =
    (!q.outdated && generatedAnswer(q)) || (['manual', 'image'].includes(q.answerSource) ? q.answer : '')
  const cancel = () => {
    if (!busy && (!hasEntry || window.confirm(t('Discard this attempt?')))) close()
  }
  async function submit() {
    if (!hasEntry || busy) return
    set(true)
    fail(false)
    try {
      const attempt = { id: uid(), createdAt: now(), myWork, myAnswer, corrected }
      await save({ ...q, status: corrected ? 'Corrected' : q.status, retries: [attempt, ...q.retries] })
      notify(t('Attempt saved'))
      close()
    } catch {
      fail(true)
    } finally {
      set(false)
    }
  }
  return (
    <Modal title={t('Try Again')} t={t} onClose={cancel} style={{ width: 'min(560px, calc(100% - 24px))' }}>
      <div className="dt-retry stack">
        <QuestionText q={q} t={t} retry />
        <label className="field">
          {t('New working')}
          <textarea
            rows={3}
            value={myWork}
            disabled={busy}
            onChange={(e) => work(e.target.value)}
            placeholder={t('Write your steps here.')}
          />
        </label>
        <label className="field">
          {t('New answer')}
          <input
            value={myAnswer}
            disabled={busy}
            onChange={(e) => answer(e.target.value)}
            placeholder={t('Your answer')}
          />
        </label>
        {hasEntry && (reference || pictures(q).some((img) => img.role === 'reference')) && (
          <details className="dt-exam">
            <summary>
              {t('Compare with the answer')}
              <ChevronDown size={16} />
            </summary>
            {reference && <MathText text={reference} />}
            <Gallery q={q} t={t} roles={['reference']} />
          </details>
        )}
        <label className="dt-check">
          <input
            type="checkbox"
            checked={corrected}
            disabled={busy}
            onChange={(e) => mark(e.target.checked)}
          />
          {t('Mark as corrected')}
        </label>
        <p>{t('Your original work stays unchanged. Check your answer before marking it corrected.')}</p>
        {error && (
          <p className="dt-err" role="alert">
            {t('Could not save the attempt. Check storage and try again.')}
          </p>
        )}
      </div>
      <footer className="actions">
        <button className="btn" onClick={cancel} disabled={busy}>
          {t('Cancel')}
        </button>
        <button className="btn primary" disabled={!hasEntry || busy} onClick={submit}>
          {busy ? t('Saving…') : t('Save attempt')}
        </button>
      </footer>
    </Modal>
  )
}

function NoteDialog({ q, t, save, close, notify }: DialogProps) {
  const [note, write] = useState(q.note)
  const [busy, set] = useState(false)
  const [error, fail] = useState(false)
  const cancel = () => {
    if (!busy && (note === q.note || window.confirm(t('Discard unsaved notes?')))) close()
  }
  async function submit() {
    if (busy) return
    set(true)
    try {
      await save({ ...q, note })
      notify(t('Note saved'))
      close()
    } catch {
      fail(true)
    } finally {
      set(false)
    }
  }
  return (
    <Modal title={q.note ? t('Edit note') : t('Add Note')} t={t} onClose={cancel}>
      <textarea
        autoFocus
        rows={6}
        value={note}
        disabled={busy}
        aria-label={t('My notes')}
        placeholder={t('What will you do differently next time?')}
        onChange={(e) => write(e.target.value)}
      />
      {error && (
        <p role="alert" className="dt-err">
          {t('Could not save the note. Check storage and try again.')}
        </p>
      )}
      <footer className="actions">
        <button className="btn" disabled={busy} onClick={cancel}>
          {t('Cancel')}
        </button>
        <button className="btn primary" disabled={busy} onClick={submit}>
          {t('Save note')}
        </button>
      </footer>
    </Modal>
  )
}
function GenerateDialog({
  q,
  t,
  close,
  notify,
  save,
  onDiagnose,
  onSolve,
  diagnose,
  refresh,
}: DialogProps &
  Pick<Props, 'onDiagnose' | 'onSolve'> & { diagnose: boolean; refresh: (show: boolean) => void }) {
  const [prefs, set] = useState(q.prefs)
  const [busy, wait] = useState<'request' | 'saving'>()
  const [error, fail] = useState('')
  const controller = useRef<AbortController | null>(null)
  useEffect(() => () => controller.current?.abort(), [])
  function cancel() {
    if (busy === 'saving') return
    controller.current?.abort()
    close()
  }
  async function generate(includePhotos: boolean) {
    if (busy || hasUnclearText(q) || q.pendingRecognition || q.pendingCourseIds) return
    const request = new AbortController()
    controller.current = request
    const problem = { ...q, prefs }
    wait('request')
    fail('')
    try {
      const payload = includePhotos ? approvePhotos(problem) : problem
      const result = diagnose
        ? await onDiagnose(payload, request.signal)
        : {
            solution: await onSolve(payload, request.signal),
            diagnosis: q.outdated || needsClarification(q) ? undefined : q.diagnosis,
          }
      if (request.signal.aborted) return
      wait('saving')
      try {
        await save({
          ...problem,
          ...result,
          submission: q.submission || { myWork: q.myWork, myAnswer: q.myAnswer },
          answerSource: q.answerSource === 'none' ? 'ai' : q.answerSource,
          categoryReview: diagnose
            ? q.mistake && (q.categoryReview || q.mistake !== q.diagnosis?.mistakeCategory)
              ? 'edited'
              : undefined
            : q.categoryReview,
          mistake:
            diagnose && !q.categoryReview && q.mistake === q.diagnosis?.mistakeCategory ? '' : q.mistake,
          outdated: false,
        })
      } catch {
        fail(t('Could not save the result. Check storage and try again.'))
        return
      }
      notify(t('New explanation saved'))
      refresh(prefs.mode !== 'guided' && !prefs.collapse)
      close()
    } catch (e) {
      if (!request.signal.aborted) fail(aiError(e, t))
    } finally {
      wait(undefined)
    }
  }
  return (
    <Modal title={diagnose ? t('Analyze My Mistake') : t('Get Solution')} t={t} onClose={cancel}>
      <fieldset className="dt-config" disabled={!!busy}>
        <SolutionControls t={t} prefs={prefs} changePrefs={(patch) => set({ ...prefs, ...patch })} />
        {q.solution && (
          <p>
            {t(
              'The generated explanation will replace the previous one. Your submitted answers and photos will stay in the notebook.',
            )}
          </p>
        )}
        {q.uncertain.length > 0 && (
          <p className="dt-warning">
            {t('Recognition is uncertain. Check the highlighted details before requesting feedback.')}
          </p>
        )}
        {diagnose && !q.myWork && !q.myAnswer && (
          <p>
            {t(
              'Add working for personal feedback. With no submitted work, you can get a general explanation.',
            )}
          </p>
        )}
      </fieldset>
      {error && (
        <p role="alert" className="dt-err">
          {error}
        </p>
      )}
      <AIReview
        q={q}
        t={t}
        busy={busy}
        cancel={cancel}
        submit={generate}
        button={
          busy ? (
            <>
              <LoaderCircle className="spinner" />
              {busy === 'saving' ? t('Saving…') : t('Analyzing…')}
            </>
          ) : (
            t('Agree and generate')
          )
        }
      />
    </Modal>
  )
}

export function Detail(props: Props) {
  const { q, t, back, star, edit, notify, remove, save, hasAI, onSolve, onDiagnose } = props
  const [panel, open] = useState<Panel>()
  const [busy, set] = useState(false)
  const [expanded, reveal] = useState(!q.outdated && !q.prefs.collapse && q.prefs.mode !== 'guided')
  const [hintCount, hints] = useState(q.prefs.mode === 'guided' ? 1 : 0)
  const close = () => open(undefined)
  const common = { q, t, notify, save, close }
  const copyable = [q.body, ...q.options, q.diagram].filter(Boolean).join('\n')
  const vocabulary = Array.from(new Set([...q.vocabulary, ...(q.solution?.vocabulary || [])]))
  const d = q.diagnosis
  const s = q.solution
  const title =
    q.demo && d
      ? t('Sample AI Analysis')
      : d
        ? t('AI Mistake Analysis')
        : s
          ? t('AI Solution')
          : t('Question details')
  const hasAnswer = !!(
    s ||
    d ||
    q.answer ||
    q.teacherComments ||
    pictures(q).some((img) => img.role === 'reference')
  )
  const reviewFirst = hasUnclearText(q) || q.pendingRecognition || !!q.pendingCourseIds
  const hintList = s?.hints.filter(Boolean) || []
  useEffect(() => {
    function escape(e: KeyboardEvent) {
      if (
        e.key !== 'Escape' ||
        e.defaultPrevented ||
        e.isComposing ||
        document.querySelector('dialog[open], .scan-overlay')
      )
        return
      e.preventDefault()
      if (!busy) back()
    }
    window.addEventListener('keydown', escape)
    return () => window.removeEventListener('keydown', escape)
  })
  async function update(patch: Partial<Question>, message: string) {
    if (busy) return
    set(true)
    try {
      await save({ ...q, ...patch })
      notify(message)
    } catch {
      notify(t('Save failed. Check storage and try again.'))
    } finally {
      set(false)
    }
  }
  return (
    <div className="dt-root">
      <header className="dt-toolbar">
        <div>
          <button className="icon-btn" onClick={back} aria-label={t('Back')}>
            <ChevronLeft />
          </button>
          <h1>{title}</h1>
          <button
            className="icon-btn"
            onClick={star}
            aria-pressed={q.favorite}
            aria-label={q.favorite ? t('Remove favorite') : t('Add to favorites')}
          >
            <Bookmark fill={q.favorite ? 'currentColor' : 'none'} />
          </button>
        </div>
      </header>
      <main className="dt-main">
        <section className="panel dt-card dt-question" aria-label={t('Original Question')}>
          <div className="dt-tags">
            <span>{q.course.id === 'high-math' ? t('High School Math') : courseName(q.course, t)}</span>
            {q.topic && (
              <span>
                <MathText text={q.topic} />
              </span>
            )}
          </div>
          <QuestionText q={q} t={t} />
          {reviewFirst && (
            <div className="dt-warning">
              <p>{t('Check the course and recognized text before requesting feedback.')}</p>
              <button className="link dt-link" onClick={edit}>
                <PenLine />
                {t('Review text')}
              </button>
            </div>
          )}
          {q.outdated && (
            <div className="dt-warning">
              <h4>
                <CircleAlert size={17} />
                {t('Previous analysis may be outdated')}
              </h4>
              {t('This question or your work has changed. Earlier feedback applies to the previous version.')}
            </div>
          )}
          <YourWork q={q} t={t} d={expanded && !q.outdated ? d : undefined} />
        </section>
        <div className="dt-feedback-column">
          {hasAnswer &&
            (expanded ? (
              <section className="panel dt-card dt-diagnosis">
                {q.outdated && <small>{t('Previous feedback · May be outdated')}</small>}
                <Answer q={q} t={t} d={d} edit={edit} />
              </section>
            ) : (
              <section className="panel dt-card">
                {!q.outdated &&
                  hintList.slice(0, hintCount).map((text, i) => (
                    <div className="dt-guidance" key={i}>
                      <b>
                        {t('Hint')} {i + 1}
                      </b>
                      <MathText text={text} />
                    </div>
                  ))}
                {!q.outdated && hintCount < hintList.length && (
                  <button className="link dt-link" onClick={() => hints(hintCount + 1)}>
                    <Lightbulb />
                    {hintCount ? t('Next hint') : t('Get a hint')}
                  </button>
                )}
                <button className="btn soft" onClick={() => reveal(true)}>
                  <Eye />
                  {q.outdated ? t('Show previous feedback') : d ? t('Show analysis') : t('Show answer')}
                </button>
              </section>
            ))}
          <button className="btn primary dt-try" onClick={() => open('retry')}>
            <RotateCw />
            {t('Try Again')}
          </button>
          {expanded && (s || d) && !needsClarification(q) && <Reasoning q={q} t={t} d={d} />}
          <section className="panel dt-card">
            <div className="dt-buttons dt-tools">
              <button className="link" onClick={edit} aria-label={t('Edit question')}>
                <PenLine />
                {t('Edit')}
              </button>
              <button className="link" onClick={() => open('note')}>
                <NotebookPen />
                {q.note ? t('Edit note') : t('Add Note')}
              </button>
              {!!copyable && (
                <button
                  className="link"
                  onClick={() =>
                    copyText(copyable)
                      .then(() => notify(t('Question copied')))
                      .catch(() => notify(t('Clipboard unavailable. Select the question text to copy.')))
                  }
                >
                  <Copy />
                  {t('Copy')}
                </button>
              )}
              {hasAnswer && expanded && (
                <button className="link" onClick={() => reveal(false)}>
                  <EyeOff />
                  {t('Hide answer')}
                </button>
              )}
            </div>
            {q.note && (
              <div className="dt-guidance">
                <b>{t('My notes')}</b>
                <MathText text={q.note} />
              </div>
            )}
            <label className="field">
              {t('Correction status')}
              <select
                aria-label={t('Correction status')}
                value={q.status}
                disabled={busy}
                onChange={(e) =>
                  update({ status: e.target.value as Question['status'] }, t('Status updated'))
                }
              >
                {corrections.map((state) => (
                  <option key={state} value={state}>
                    {t(state)}
                  </option>
                ))}
              </select>
            </label>
            {(!d || (expanded && d.analysisStatus !== 'correct')) && !q.outdated && (
              <Category q={q} t={t} update={update} busy={busy} />
            )}
            {hasAI && !q.demo && !reviewFirst && (
              <div className="stack">
                <button className="btn soft" onClick={() => open('generate')}>
                  <Sparkles />
                  {d ? t('Analyze again') : t('Analyze My Mistake')}
                </button>
                <button className="btn" onClick={() => open('solve')}>
                  <BookOpenCheck />
                  {s ? t('Regenerate solution') : t('Get Solution')}
                </button>
              </div>
            )}
            {!hasAI && !q.demo && !s && (
              <p className="dt-muted">
                {t('AI is unavailable here. You can add a reference answer or review your work on your own.')}
              </p>
            )}
            {(s || d) && (
              <p className="dt-muted">
                {q.demo
                  ? t('This is a sample analysis of an original practice question.')
                  : t('AI feedback can contain mistakes. Check the reasoning before relying on it.')}
              </p>
            )}
          </section>
          <section className="panel dt-card">
            {q.submission && (q.submission.myAnswer || q.submission.myWork) && (
              <details>
                <summary>
                  <BookOpenCheck size={17} />
                  {t('Original submission')}
                  <ChevronDown size={17} />
                </summary>
                <MathText text={[q.submission.myWork, q.submission.myAnswer].filter(Boolean).join('\n')} />
              </details>
            )}
            <details>
              <summary>
                <History size={18} />
                {t('Retry history')} · {q.retries.length}
                <ChevronDown size={18} />
              </summary>
              {!q.retries.length && <p className="dt-muted">{t('Your next attempt will appear here.')}</p>}
              {q.retries.map((r, i) => (
                <div key={r.id} className="dt-attempt">
                  <div className="dt-head">
                    <b>
                      {t('Attempt')} {q.retries.length - i}
                    </b>
                    <small>{dateText(r.createdAt, t, true)}</small>
                  </div>
                  {r.myWork && <MathText text={r.myWork} />}
                  {r.myAnswer && (
                    <div className="dt-option">
                      <MathText text={r.myAnswer} />
                    </div>
                  )}
                  {r.corrected && (
                    <small>
                      <CircleCheck size={14} /> {t('Marked corrected')}
                    </small>
                  )}
                </div>
              ))}
            </details>
            {vocabulary.length > 0 && (
              <details>
                <summary>
                  <BookText size={17} />
                  {t('Key vocabulary')}
                  <ChevronDown size={17} />
                </summary>
                <div className="dt-terms">
                  {vocabulary.map((term) => (
                    <span key={term}>
                      <MathText text={term} />
                    </span>
                  ))}
                </div>
              </details>
            )}
          </section>
          <RecordDetails q={q} t={t} />
          <button className="dt-remove" onClick={remove}>
            <Trash2 size={16} />
            {t('Delete question')}
          </button>
        </div>
      </main>
      {panel === 'retry' && <RetryDialog {...common} />}
      {panel === 'note' && <NoteDialog {...common} />}
      {(panel === 'generate' || panel === 'solve') && (
        <GenerateDialog
          {...common}
          onDiagnose={onDiagnose}
          onSolve={onSolve}
          diagnose={panel === 'generate'}
          refresh={(show) => {
            reveal(show)
            hints(1)
            window.scrollTo(0, 0)
          }}
        />
      )}
    </div>
  )
}
