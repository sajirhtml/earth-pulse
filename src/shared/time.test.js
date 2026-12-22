import { test } from 'node:test'
import assert from 'node:assert/strict'
import { dateLabel, whenLabel } from './time.js'

// Built from local time, so the expected labels hold in any time zone.
const time = (day, hour, minute = 0, year = 2026) => new Date(year, 11, day, hour, minute).getTime()
const NOW = time(10, 14, 20)

test('a time today is just the clock; older ones say which day', () => {
  assert.equal(whenLabel(time(10, 9, 5), NOW), '09:05')
  assert.equal(whenLabel(time(9, 23, 0), NOW), 'Yesterday 23:00')
  assert.equal(whenLabel(time(7, 8, 30), NOW), '7 Dec 08:30')
})

test('a time in another year says which year', () => {
  assert.equal(whenLabel(time(7, 8, 30, 2025), NOW), '7 Dec 2025 08:30')
  assert.equal(whenLabel(time(31, 23, 0, 2025), new Date(2026, 0, 1, 9).getTime()), 'Yesterday 23:00')
})

test('times from the server work as they are', () => {
  assert.equal(whenLabel(new Date(time(10, 9, 5)).toISOString(), NOW), '09:05')
  assert.equal(dateLabel(new Date(time(3, 9)).toISOString()), '3 Dec 2026')
})
