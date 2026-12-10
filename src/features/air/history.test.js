// Tests for replaying recorded positions. Run from the project root:
//   node --test "src/features/air/*.test.js"
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { boundsOf, flightLabel, positionAt, splitFlights } from './history.js'

// Local time, so the labels read the same in any time zone.
const START = new Date(2026, 11, 10, 14, 5).getTime()
const point = (minutes, longitude = 90, latitude = 23, extra) => ({
  at: new Date(START + minutes * 60000).toISOString(),
  longitude,
  latitude,
  altitude: 1000,
  speed: 100,
  heading: 90,
  onGround: false,
  ...extra,
})

test('a gap of more than ten minutes starts a new flight, newest first', () => {
  const flights = splitFlights([point(0, 1), point(1, 2), point(11, 3), point(22, 4), point(23, 5)])
  assert.deepEqual(flights.map((flight) => flight.map((p) => p.longitude)), [[4, 5], [1, 2, 3]])
})

test('a lone position is not a flight, since there is nothing to replay', () => {
  assert.deepEqual(splitFlights([point(0)]), [])
  assert.deepEqual(splitFlights([]), [])
  assert.equal(splitFlights([point(0), point(1, 91), point(60)]).length, 1)
})

test('crossing the date line stays one short line', () => {
  const [flight] = splitFlights([point(0, 179.9), point(1, -179.9)])
  assert.ok(Math.abs(flight[1].longitude - 180.1) < 1e-9)
})

test('between two positions the aircraft is shown part of the way', () => {
  const [flight] = splitFlights([point(0, 10, 20, { altitude: 1000 }), point(2, 12, 24, { altitude: 2000, speed: 200 })])
  const middle = positionAt(flight, START + 60000)
  assert.deepEqual(
    [middle.longitude, middle.latitude, middle.altitude, middle.speed, middle.at],
    [11, 22, 1500, 150, START + 60000],
  )
})

test('before the start and after the end it stays at the ends', () => {
  const [flight] = splitFlights([point(0, 10), point(2, 12)])
  assert.equal(positionAt(flight, START - 5000).longitude, 10)
  assert.equal(positionAt(flight, START + 999999).longitude, 12)
})

test('a missing altitude does not become a wrong number', () => {
  const [flight] = splitFlights([point(0, 10, 20, { altitude: null }), point(2, 12, 20, { altitude: 2000 })])
  assert.equal(positionAt(flight, START + 60000).altitude, 2000)
})

test('flights are named by day and time', () => {
  const [flight] = splitFlights([point(0), point(9, 91), point(18, 92)])
  assert.equal(flightLabel(flight, new Date(2026, 11, 10, 20)), 'Today 14:05 – 14:23')
  assert.equal(flightLabel(flight, new Date(2026, 11, 11, 1)), 'Yesterday 14:05 – 14:23')
  assert.equal(flightLabel(flight, new Date(2026, 11, 14)), '10 Dec 14:05 – 14:23')
})

test('the bounds hold the whole flight, so the map can frame it', () => {
  const [flight] = splitFlights([point(0, 10, 25), point(1, 14, 21), point(2, 12, 23)])
  assert.deepEqual(boundsOf(flight), [[10, 21], [14, 25]])
})
