import { test } from 'node:test'
import assert from 'node:assert/strict'
import { areaKm, axisMax, bucketTraffic } from './traffic.js'

// Built from local time, so the expected hours hold in any time zone.
const time = (day, hour, minute = 0) => new Date(2026, 11, day, hour, minute).getTime()
const sample = (at, low, mid, high) => ({ at: new Date(at).toISOString(), low, mid, high })
const NOW = time(10, 14, 20)

test('the last 24 hours become one bar for each clock hour, ending with this one', () => {
  const bars = bucketTraffic([], 24, NOW)
  assert.equal(bars.length, 24)
  assert.equal(bars.at(-1).start, time(10, 14))
  assert.equal(bars.at(-1).end, time(10, 15))
  assert.equal(bars[0].start, time(9, 15))
})

test('a bar shows the average of the counts made in that hour', () => {
  const bars = bucketTraffic(
    [sample(time(10, 13, 5), 2, 4, 10), sample(time(10, 13, 55), 4, 4, 13), sample(time(10, 14, 5), 1, 0, 0)],
    24,
    NOW,
  )
  const { samples, low, mid, high, total } = bars.at(-2)
  assert.deepEqual({ samples, low, mid, high, total }, { samples: 2, low: 3, mid: 4, high: 12, total: 19 })
  assert.equal(bars.at(-1).total, 1)
})

test('an hour with no counts is marked as empty, and older counts are left out', () => {
  const bars = bucketTraffic([sample(time(9, 14, 30), 9, 9, 9)], 24, NOW)
  assert.ok(bars.every((bar) => bar.samples === 0 && bar.total === 0))
})

test('seven days become four bars a day, starting at midnight, 6, noon and 6', () => {
  const bars = bucketTraffic([sample(time(10, 13, 0), 1, 2, 3)], 168, NOW)
  assert.equal(bars.length, 28)
  assert.equal(bars.at(-1).start, time(10, 12))
  assert.equal(bars.at(-1).total, 6)
  assert.ok(bars.every((bar) => new Date(bar.start).getHours() % 6 === 0))
})

test('the top of the chart is a round number that fits the tallest bar', () => {
  assert.deepEqual([0, 3, 7, 41, 100, 101, 2400].map(axisMax), [4, 4, 10, 50, 100, 150, 3000])
})

test('an area radius in nautical miles is shown in round kilometres', () => {
  assert.equal(areaKm(75), 140)
  assert.equal(areaKm(250), 460)
})
