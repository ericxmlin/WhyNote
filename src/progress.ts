import type { Question } from './types'
// Monday midnight to the next Monday in the student's local time zone.
export function weeklyProgress(qs: Pick<Question, 'createdAt' | 'demo' | 'status'>[], now = new Date()) {
  const start = new Date(now)
  start.setHours(0, 0, 0, 0)
  start.setDate(start.getDate() - ((start.getDay() + 6) % 7))
  const week = qs.filter((q) => !q.demo && new Date(q.createdAt) >= start && new Date(q.createdAt) <= now)
  const count = week.length
  const corrected = week.filter((q) => q.status === 'Corrected').length
  return { count, corrected, percent: count ? Math.round((corrected * 100) / count) : 0 }
}
