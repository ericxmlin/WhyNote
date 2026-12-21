import test from 'node:test'
import assert from 'node:assert/strict'
import { weeklyProgress } from '../src/progress'
import type { Correction } from '../src/types'

const now = new Date(2026, 6, 15, 12)
const record = (status: Correction, day = 14, demo = false) => ({
  createdAt: new Date(2026, 6, day).toISOString(),
  status,
  demo,
})
test('a new account, even with corrected samples, starts at zero', () => {
  assert.deepEqual(weeklyProgress([record('Corrected', 14, true), record('Corrected', 12)], now), {
    count: 0,
    corrected: 0,
    percent: 0,
  })
})
test('weekly totals use local Monday, exclude future records, and require confirmation', () => {
  const records = [
    ...Array.from({ length: 9 }, () => record('Corrected', 13)),
    record('Unreviewed'),
    record('Needs Correction'),
    record('Unreviewed'),
    record('Corrected', 12),
    record('Corrected', 18),
  ]
  assert.deepEqual(weeklyProgress(records, now), { count: 12, corrected: 9, percent: 75 })
})
