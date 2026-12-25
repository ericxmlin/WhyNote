import assert from 'node:assert/strict'
import { test } from 'node:test'
import { samples } from '../src/curricula'
import { approvePhotos, photoData, problemData } from '../src/services/ai'
import { validPass, validateGateway } from '../src/services/personal'
const q = {
  ...samples('guest')[0],
  original: 'private main',
  enhanced: 'crop A',
  note: 'private note',
  photos: [{ role: 'reference' as const, original: 'private second', enhanced: 'crop B' }],
}
test('both images are opt-in and can be sent only once per confirmed snapshot', () => {
  const no = problemData(q)
  assert.equal(no.image, '')
  assert.deepEqual(no.photos, [])
  assert.throws(() => photoData(q, true), /Review/)
  const ticket = approvePhotos(q)
  const content = problemData(ticket)
  assert.equal(content.image, 'crop A')
  assert.equal(content.photos[0].image, 'crop B')
  assert(!JSON.stringify(content).includes('private'))
  assert.equal(problemData(ticket).image, '')
  assert.equal(problemData(structuredClone(approvePhotos(q))).image, '')
  assert.throws(() => problemData({ ...q, pendingRecognition: true }), /Confirm/)
})
test('missing primary, missing extra or unchanged originals never upload', () => {
  for (const damaged of [
    { ...q, enhanced: '' },
    { ...q, enhanced: q.original },
    { ...q, photos: [{ ...q.photos[0], enhanced: '' }] },
    { ...q, photos: [{ ...q.photos[0], enhanced: q.photos[0].original }] },
  ]) {
    assert.throws(() => approvePhotos(damaged), /processed/)
    assert(!JSON.stringify(problemData(damaged)).includes('private'))
  }
})
test('require fixed secure origin and a short-lived gateway credential', () => {
  for (const value of [
    'http://insecure.example',
    'https://user@bad.example',
    'https://bad.example/path',
    'https://bad.example?x=2',
    'javascript:bad',
    'https://bad.example/#foo',
  ])
    assert.equal(validateGateway(value), '')
  assert.equal(validateGateway('https://user.example/'), 'https://user.example')
  assert(!validPass('sk-fake'))
  assert(!validPass('wb_bad'))
})
