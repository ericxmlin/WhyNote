import { test } from 'node:test'
import assert from 'node:assert/strict'
import { samples } from '../src/curricula'
import { generatedAnswer, hasUnclearText, photosOf, processed } from '../src/screens/AIReview'

const question = samples('guest').find((q) => q.course.id === 'high-math')!

test('review blocks unclear choices, teacher comments and OCR markers', () => {
  assert.equal(hasUnclearText(question), false)
  assert.equal(hasUnclearText({ ...question, teacherComments: 'Check [?] units' }), true)
  assert.equal(hasUnclearText({ ...question, options: ['2[?]'] }), true)
  assert.equal(hasUnclearText({ ...question, uncertain: ['Check the exponent'] }), true)
})

test('photo review disallows original-only images in either position', () => {
  const original = 'data:image/jpeg;base64,b3JpZ2luYWw='
  const enhanced = 'data:image/jpeg;base64,Y3JvcA=='
  const extra = { original, enhanced, role: 'working' as const }
  const q = { ...question, original, enhanced, photos: [extra] }
  assert.equal(photosOf(q).every(processed), true)
  assert.equal(photosOf({ ...q, enhanced: '' }).every(processed), false)
  assert.equal(photosOf({ ...q, photos: [{ ...extra, enhanced: '' }] }).every(processed), false)
  assert.equal(photosOf({ ...q, photos: [{ ...extra, enhanced: original }] }).every(processed), false)
})

test('clarification prompts cannot become correct answers or retry references', () => {
  const solution = { ...question.solution!, final: 'Check the unclear exponent.' }
  for (const analysisStatus of ['recognition_uncertain', 'incomplete_question'] as const) {
    const diagnosis = { ...question.diagnosis!, analysisStatus, correctAnswer: '' }
    assert.equal(generatedAnswer({ ...question, diagnosis, solution }), '')
  }
  assert.equal(generatedAnswer(question), question.diagnosis!.correctAnswer)
  assert.equal(generatedAnswer({ ...question, diagnosis: undefined }), question.solution!.final)
})
