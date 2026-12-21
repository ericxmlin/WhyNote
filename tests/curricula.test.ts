import assert from 'node:assert/strict'
import test from 'node:test'
import katex from 'katex'
import { checkAnalysis } from '../server/analysis'
import { solveInput } from '../server/schemas'
import { problemData } from '../src/services/ai'
import {
  catalog,
  courseName,
  createCustom,
  curriculumInfo,
  gradeName,
  grades,
  questionTypes,
  samples,
  systemName,
  systems,
  topics,
  typeName,
  versionName,
  versions,
} from '../src/curricula'
import { mistakes, type T } from '../src/types'

const en: T = (value) => value
const noCJK = (data: unknown) => assert.doesNotMatch(JSON.stringify(data), /\p{Script=Han}/u)

test('64 presets cover seven school systems with English-only metadata', () => {
  const all = systems.flatMap(catalog)
  assert.deepEqual(Object.fromEntries(systems.map((system) => [system, catalog(system).length])), {
    ap: 20,
    primary: 4,
    middle: 9,
    high: 8,
    'china-primary': 5,
    'china-middle': 9,
    'china-high': 9,
    custom: 0,
  })
  assert.equal(new Set(all.map((c) => c.id)).size, all.length)
  for (const c of all) {
    assert.ok(grades(c.system).includes(c.grade), c.id)
    assert.ok(versions(c).includes(c.version), c.id)
    const display = [
      courseName(c, en),
      gradeName(c.grade, en),
      systemName(c.system, en),
      versionName(c.version, en),
    ]
    assert.ok(display.every(Boolean))
    const info = curriculumInfo(c, en)
    assert.ok(info.source && info.rule && info.terms.length)
    const types = questionTypes(c, en)
    for (const labels of [topics(c, en), types, versions(c), grades(c.system)]) {
      assert.ok(labels.length && labels.every(Boolean))
      assert.equal(labels.length, new Set(labels).size, c.id)
    }
    noCJK([c, display, info, types, versions(c), grades(c.system)])
    assert.deepEqual(
      types.map((type) => typeName(type, en)),
      types,
    )
  }
})

test('AP metadata includes source links and leaves unreviewed frameworks unverified', () => {
  assert.deepEqual(grades('ap'), ['Grade 9', 'Grade 10', 'Grade 11', 'Grade 12', 'Other'])
  for (const course of catalog('ap')) {
    const types = questionTypes(course, en)
    assert.equal(types.includes('DBQ'), course.id.endsWith('history'))
    assert.equal(types.includes('LEQ'), course.id.endsWith('history'))
    assert.equal(types.includes('SAQ'), course.id.endsWith('history'))
    assert.equal(types.includes('AAQ'), course.id === 'ap-psychology')
    if (course.id === 'ap-chemistry') assert.deepEqual(types, ['MCQ', 'FRQ'])
    const meta = curriculumInfo(course, en)
    assert.equal(new URL(meta.source).origin, 'https://apcentral.collegeboard.org')
    assert.equal(meta.verified, false)
    assert.equal(meta.frameworkYear, null)
    assert.match(meta.version, /Unverified/)
  }
  const [chemistry, calculus, physics, biology] = catalog('ap')
  assert.equal(chemistry.id, 'ap-chemistry')
  assert.equal(calculus.id, 'ap-calculus-bc')
  assert.equal(physics.id, 'ap-physics-1')
  assert.equal(biology.id, 'ap-biology')
  assert.deepEqual(courseName(physics, en), 'AP Physics 1')
  assert.match(curriculumInfo(physics, en).rule, /algebra/)
  assert.match(curriculumInfo(chemistry, en).rule, /equilibrium/)
  assert.match(curriculumInfo(calculus, en).rule, /endpoints/)
  assert.match(curriculumInfo(biology, en).rule, /mechanism/)
  for (const c of [chemistry, calculus, physics, biology]) assert.ok(topics(c, en).length >= 10)
})

test('Custom course names and grades are retained without inheriting official topics', () => {
  const a = createCustom('custom', '  Logic  ', 'Sem. 2')
  const b = createCustom('custom', 'Logic', 'Sem. 2')
  assert.notEqual(a.id, b.id)
  assert.equal(courseName(a, en), 'Logic')
  assert.equal(gradeName(a.grade, en), 'Sem. 2')
  assert.deepEqual(topics(a, en), [])
  assert.equal(curriculumInfo(a, en).source, 'User defined')
})

test('Demos use nine distinct courses and are detached across users and edits', () => {
  const now = new Date(2026, 0, 5)
  const first = samples('one', now)
  assert.equal(first.length, 9)
  assert.deepEqual(
    first.map((q) => q.course.id),
    [
      'high-math',
      'ap-chemistry',
      'ap-physics-1',
      'ap-biology',
      'ap-calculus-bc',
      'primary-math',
      'middle-math',
      'high-physics',
      'high-chemistry',
    ],
  )
  assert.equal(new Set(first.map((q) => q.id)).size, 9)
  assert.deepEqual(
    first.map((q) => q.createdAt),
    first
      .map((q) => q.createdAt)
      .sort()
      .reverse(),
  )
  assert.ok(first.every((q) => new Date(q.createdAt) <= now && q.userId === 'one'))
  noCJK(first)
  const a = first[0]
  a.solution!.steps[0] = 'edited'
  a.diagnosis!.steps[0].feedback = 'edited'
  a.course.grade = 'edited'
  a.myWork = 'edited'
  assert.notEqual(a.submission!.myWork, 'edited')
  const b = samples('two', now)[0]
  assert.notEqual(b.solution!.steps[0], 'edited')
  assert.notEqual(b.diagnosis!.steps[0].feedback, 'edited')
  assert.notEqual(b.course.grade, 'edited')
})

test('Sample analysis identifies the first error without manufacturing one in a valid alternative solution', () => {
  const records = samples('guest')
  const [quadratic, chemistry, physics, , calculus] = records
  assert.equal(quadratic.diagnosis!.firstIncorrectStep, 3)
  assert.equal(quadratic.diagnosis!.mistakeCategory, 'Missing Condition')
  assert.equal(quadratic.answer, '$0$')
  assert.equal(chemistry.diagnosis!.mistakeCategory, 'Incomplete Explanation')
  assert.match(chemistry.diagnosis!.whyItHappened, /conceptual error/)
  assert.equal(physics.diagnosis!.firstIncorrectStep, 2)
  assert.equal(calculus.diagnosis!.analysisStatus, 'correct')
  assert.equal(calculus.diagnosis!.firstIncorrectStep, null)
  assert.equal(calculus.diagnosis!.mistakeCategory, null)
  for (const q of records) {
    assert.match(q.id, /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/)
    assert.ok(questionTypes(q.course, en).includes(q.type), q.type)
    assert.ok(topics(q.course, en).includes(q.topic), q.topic)
    assert.ok(q.demo && q.answerSource === 'demo' && q.solution && q.diagnosis && q.submission)
    assert.equal(q.answer, q.solution.final)
    assert.equal(q.answer, q.diagnosis.correctAnswer)
    assert.equal(q.myAnswer, q.submission.myAnswer)
    assert.equal(q.myAnswer, q.diagnosis.studentAnswer)
    assert.equal(q.myWork, q.diagnosis.steps.map((s) => s.content).join('\n'))
    assert.ok(q.diagnosis.steps.every((s) => s.feedback && s.content))
    assert.ok(q.diagnosis.steps.some((s) => s.status === 'correct'))
    assert.equal(
      q.diagnosis.firstIncorrectStep,
      q.diagnosis.steps.find((s) => s.status === 'incorrect')?.stepNumber ?? null,
    )
    if (q.diagnosis.firstIncorrectStep) {
      assert.ok(q.diagnosis.mistakeCategory && mistakes.includes(q.diagnosis.mistakeCategory))
      assert.ok(
        q.diagnosis.mistakeTitle && q.diagnosis.whyItHappened && q.diagnosis.howToFix && q.diagnosis.takeaway,
      )
    }
    assert.ok(q.solution.steps.length >= 3 && q.solution.hints.length >= 2)
    assert.ok(Object.values(q.solution).every((value) => value.length))
  }
})

test('Every demo satisfies the same input and feedback checks as the live service', () => {
  for (const q of samples('guest')) {
    const input = solveInput.parse(problemData(q))
    const result = { diagnosis: q.diagnosis, solution: q.solution }
    assert.deepEqual(checkAnalysis(result, input), result)
  }
})

test('KaTeX renders every expression in the prompts, original attempts, hints, solutions and feedback', () => {
  let count = 0
  function inspect(value: unknown) {
    if (value && typeof value === 'object') return Object.values(value).forEach(inspect)
    if (typeof value !== 'string') return
    assert.equal((value.match(/\$/g) ?? []).length % 2, 0)
    for (const [, formula] of value.matchAll(/\$(.+?)\$/g)) {
      katex.renderToString(formula, { throwOnError: true, maxSize: 10, maxExpand: 500, trust: false })
      count++
    }
  }
  inspect(samples('guest'))
  assert.ok(count > 100)
})
