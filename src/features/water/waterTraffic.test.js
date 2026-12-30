import { test } from 'node:test'
import assert from 'node:assert/strict'
import { bucketWaterTraffic, waterAxisMax } from './waterTraffic.js'

const time = (day, hour, minute = 0) => new Date(2026, 11, day, hour, minute).getTime()
const sample = (at, cargo, tanker = 0) => ({ at: new Date(at).toISOString(), cargo, tanker })
const NOW = time(10, 14, 20)

test('water counts are averaged by hour, with empty hours left as gaps', () => {
  const bars = bucketWaterTraffic([
    sample(time(10, 13, 5), 2, 1),
    sample(time(10, 13, 55), 4, 3),
    sample(time(10, 14, 5), 1),
  ], 24, NOW)
  assert.equal(bars.length, 24)
  assert.equal(bars.at(-2).cargo, 3)
  assert.equal(bars.at(-2).tanker, 2)
  assert.equal(bars.at(-2).total, 5)
  assert.equal(bars.at(-1).total, 1)
  assert.equal(bars[0].samples, 0)
})

test('seven days become 28 six-hour bars and the axis accommodates the largest count', () => {
  const bars = bucketWaterTraffic([sample(time(10, 13), 7)], 168, NOW)
  assert.equal(bars.length, 28)
  assert.equal(bars.at(-1).start, time(10, 12))
  assert.equal(bars.at(-1).total, 7)
  assert.equal(waterAxisMax(41), 50)
})
