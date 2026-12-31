import { test } from 'node:test'
import assert from 'node:assert/strict'
import { addTripPoint, isPrecise, MAX_TRIP_POINTS } from './trip.js'

const step = (i) => [90.4 + i * 0.0002, 23.8] // about 20 m apart

test('a trip goes by the accuracy the device reported, not the one drawn on the map', () => {
  const lngLat = step(0)
  assert.equal(isPrecise({ lngLat, accuracy: 1000, measuredAccuracy: 12 }), true)
  assert.equal(isPrecise({ lngLat, accuracy: 1000, measuredAccuracy: 80 }), false)
  assert.equal(isPrecise(null), false)
})

test('a position less than 10 m from the last one is not added', () => {
  const path = [step(0)]
  assert.equal(addTripPoint(path, [90.40001, 23.8]), path)
  assert.deepEqual(addTripPoint(path, step(1)), [step(0), step(1)])
})

test('a very long trip keeps its beginning and stays under the limit', () => {
  let path = []
  for (let i = 0; i < 5000; i++) path = addTripPoint(path, step(i))
  assert.ok(path.length <= MAX_TRIP_POINTS)
  assert.deepEqual(path[0], step(0))
  assert.deepEqual(path[path.length - 1], step(4999))
})
