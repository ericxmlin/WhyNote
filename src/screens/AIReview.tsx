import { useState, type ReactNode } from 'react'
import { ShieldCheck } from 'lucide-react'
import { getAIInfo } from '../services/ai'
import type { Photo, PhotoRole, Question, T } from '../types'

export const roles: Record<PhotoRole, string> = {
  combined: 'Question and work',
  question: 'Question',
  working: 'My work',
  answer: 'My answer',
  reference: 'Reference answer',
}

export function photosOf(q: Question): Photo[] {
  return q.original || q.enhanced
    ? [{ original: q.original, enhanced: q.enhanced, role: q.primaryRole || 'combined' }, ...q.photos]
    : q.photos
}

export function processed(photo: Photo) {
  return (
    !!photo.enhanced &&
    photo.enhanced !== photo.original &&
    /^data:image\/(?:jpeg|png|webp);base64,/.test(photo.enhanced)
  )
}

// A clarification can occupy solution.final for transport, but it is never an answer.
export function needsClarification(q: Question) {
  const status = q.diagnosis?.analysisStatus
  return status === 'recognition_uncertain' || status === 'incomplete_question'
}

export function generatedAnswer(q: Question) {
  if (needsClarification(q)) return ''
  return q.diagnosis?.correctAnswer || q.solution?.final || ''
}

export function hasUnclearText(q: Question) {
  return (
    q.uncertain.some((entry) => !!entry.trim()) ||
    [
      q.title,
      q.body,
      q.myWork,
      q.answer,
      q.myAnswer,
      q.teacherComments,
      q.diagram,
      q.topic,
      q.unit,
      q.objective,
      ...q.options,
      ...q.concepts,
      ...q.vocabulary,
    ].some((entry) => entry?.includes('[?]'))
  )
}

type ReviewProps = {
  q: Question
  t: T
  recognize?: boolean
  busy?: 'request' | 'saving'
  cancel: () => void
  submit: (includePhotos: boolean) => void
  button: ReactNode
}

// Scoped to this dialog only. If sync changes a crop or role while the dialog is
// open, consent for the old bytes cannot be reused for the new version.
export function AIReview({ q, t, recognize = false, busy, cancel, submit, button }: ReviewProps) {
  const { images, recipient } = getAIInfo()
  const photos = photosOf(q)
  const [include, setInclude] = useState(recognize)
  const [loaded, setLoaded] = useState<Record<number, string>>({})
  const [unreadable, setUnreadable] = useState<string>()
  const [review, setReview] = useState<{ recipient: string; photos: Photo[] }>()
  const missing = photos.some((photo) => !processed(photo) || unreadable === photo.enhanced)
  const possible = images && photos.length > 0 && !missing
  const ready = possible && photos.every((p, i) => loaded[i] === p.enhanced)
  const approved =
    ready &&
    review?.recipient === recipient &&
    photos.length === review.photos.length &&
    photos.every((p, i) => p.enhanced === review.photos[i].enhanced && p.role === review.photos[i].role)
  const hasText = !!(q.body.trim() || q.diagram.trim())
  const hasQuestion = include && photos.some((p) => ['question', 'combined'].includes(p.role))
  const needsQuestion = !recognize && !hasText && !hasQuestion
  const blocked = !recognize && (hasUnclearText(q) || q.pendingRecognition || !!q.pendingCourseIds)
  const allowed = !busy && !blocked && !needsQuestion && (!include || approved)
  return (
    <>
      <div className="ai-review">
        <div className="ai-destination">
          <ShieldCheck size={19} />
          <div>
            <strong>
              {t('Send to')} {recipient}
            </strong>
            <p>
              {recognize
                ? t(
                    'The provider receives the processed photos shown below and your course details to read this question.',
                  )
                : t(
                    'The provider receives this question, your work, answers, teacher comments, course details, and explanation preferences. Personal notes and previous attempts stay out of this request.',
                  )}
            </p>
          </div>
        </div>
        {photos.length > 0 && (
          <>
            {!images ? (
              <p>
                {t(
                  'This model accepts text only. Type the question and your steps to continue without photos.',
                )}
              </p>
            ) : missing ? (
              <p className="ai-alert" role="alert">
                {t(
                  'A processed photo is missing or unreadable. Reprocess it in the editor or continue with text only. The original will never be sent to AI.',
                )}
              </p>
            ) : null}
            {!recognize && (possible || include) && (
              <label>
                <input
                  type="checkbox"
                  disabled={!!busy}
                  checked={include}
                  onChange={(e) => {
                    setInclude(e.target.checked)
                    setReview(undefined)
                  }}
                />
                {t('Include processed photos')}
              </label>
            )}
            {include && possible && (
              <>
                <p>
                  {t(
                    'Check every image. Cover names, schools, student IDs, and exam numbers before sharing. Cancel to adjust a crop.',
                  )}
                </p>
                {photos.map((p, i) => (
                  <figure key={i}>
                    <img
                      src={p.enhanced}
                      alt={t('Processed photo') + ' ' + (i + 1)}
                      onLoad={() => setLoaded((old) => ({ ...old, [i]: p.enhanced }))}
                      onError={() => setUnreadable(p.enhanced)}
                    />
                    <figcaption>
                      {i + 1} / {photos.length} · {t(roles[p.role])}
                    </figcaption>
                  </figure>
                ))}
                <label>
                  <input
                    type="checkbox"
                    disabled={!ready || !!busy}
                    checked={!!approved}
                    onChange={(e) => setReview(e.target.checked ? { photos, recipient } : undefined)}
                  />
                  {t('I reviewed the processed photos')}
                </label>
              </>
            )}
            {!include && <p>{t('No photos will be sent to AI.')}</p>}
            <p>
              {q.userId === 'guest'
                ? t('Guest Mode saves both photo versions on this device.')
                : t(
                    'Account sync separately stores both the original and processed photos in your private cloud storage.',
                  )}
            </p>
          </>
        )}
        {blocked && (
          <p className="ai-alert">
            {t('Edit this question to check the course and confirm the recognized text first.')}
          </p>
        )}
        {needsQuestion && (
          <p className="ai-alert">
            {t('Enter the question text or include a processed photo of the question.')}
          </p>
        )}
      </div>
      <footer className="actions ai-review-actions">
        <button className="btn" disabled={busy === 'saving'} onClick={cancel}>
          {t('Cancel')}
        </button>
        <button
          className="btn primary"
          disabled={!allowed}
          onClick={() => {
            if (!allowed) return
            setReview(undefined)
            submit(include)
          }}
        >
          {button}
        </button>
      </footer>
    </>
  )
}
