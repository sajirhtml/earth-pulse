import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createLimiter } from '../src/shared/limiter.js'

const MINUTE = 60 * 1000

// A limiter with a clock the test moves by hand: 3 tries every 15 minutes.
function limiterWithClock() {
  const clock = { time: 1_000_000 }
  const limiter = createLimiter({ max: 3, windowMs: 15 * MINUTE, now: () => clock.time })
  return { clock, limiter }
}

test('allows a few tries, then says how many seconds to wait', () => {
  const { clock, limiter } = limiterWithClock()
  assert.deepEqual([limiter.take('ana'), limiter.take('ana'), limiter.take('ana')], [0, 0, 0])
  clock.time += 5 * MINUTE
  assert.equal(limiter.take('ana'), 10 * 60)
  assert.equal(limiter.take('ana'), 10 * 60, 'asking again does not make the wait longer')
})

test('starts again when the time is up', () => {
  const { clock, limiter } = limiterWithClock()
  for (let i = 0; i < 4; i += 1) limiter.take('ana')
  clock.time += 15 * MINUTE
  assert.deepEqual([limiter.take('ana'), limiter.take('ana'), limiter.take('ana')], [0, 0, 0])
  assert.equal(limiter.take('ana'), 15 * 60)
})

test('counts each key on its own', () => {
  const { limiter } = limiterWithClock()
  for (let i = 0; i < 4; i += 1) limiter.take('ana')
  assert.equal(limiter.take('ben'), 0)
})

test('forgetting a key gives it all its tries back', () => {
  const { limiter } = limiterWithClock()
  for (let i = 0; i < 4; i += 1) limiter.take('ana')
  limiter.forget('ana')
  assert.equal(limiter.take('ana'), 0)
})
