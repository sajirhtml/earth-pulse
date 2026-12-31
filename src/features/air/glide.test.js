// Tests for planes flying on between two reports. Run from the project root:
//   node --test "src/features/air/*.test.js"
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { distanceMeters } from './aircraft.js'
import { drawnAt, msToNextStep, nextGlide, placeAt } from './glide.js'

const START = Date.UTC(2026, 11, 23, 12, 0, 0)
const after = (seconds) => START + seconds * 1000
// Heard from at START, flying east
const plane = (change) => ({
  icao24: 'ABC123',
  longitude: 90.4,
  latitude: 23.8,
  heading: 90,
  speed: 250,
  onGround: false,
  live: true,
  lastContact: new Date(START),
  ...change,
})
const lngLat = ({ longitude, latitude }) => [longitude, latitude]
const near = (actual, expected, within, what) =>
  assert.ok(Math.abs(actual - expected) <= within, `${what} is ${actual}, not about ${expected}`)
const samePlace = (actual, expected) => near(distanceMeters(actual, expected), 0, 0.001, 'the distance')

test('a plane flies on along its heading, at its speed', () => {
  const [lng, lat] = placeAt(plane(), after(10))
  near(distanceMeters([90.4, 23.8], [lng, lat]), 2500, 1, 'distance')
  assert.ok(lng > 90.4)
  near(lat, 23.8, 0.001, 'latitude')
})

test('a minute after its last report it waits for the next one', () => {
  near(distanceMeters([90.4, 23.8], placeAt(plane(), after(60))), 15000, 1, 'distance')
  assert.deepEqual(placeAt(plane(), after(600)), placeAt(plane(), after(60)))
})

test('it stays where it was reported on the ground, in the demo, on a saved position or without a speed or time', () => {
  for (const change of [{ onGround: true }, { live: undefined }, { live: false }, { speed: null }, { lastContact: null }]) {
    assert.deepEqual(placeAt(plane(change), after(30)), [90.4, 23.8], JSON.stringify(change))
  }
})

test('a new report never makes it jump: it closes the gap in a second and a half', () => {
  const before = nextGlide(undefined, plane(), after(0))
  const report = plane({ longitude: 90.45, latitude: 23.82, lastContact: new Date(after(15)) })
  const glide = nextGlide(before, report, after(15))
  const gapAt = (seconds) => distanceMeters(lngLat(drawnAt(glide, after(seconds))), placeAt(report, after(seconds)))

  samePlace(lngLat(drawnAt(glide, after(15))), lngLat(drawnAt(before, after(15))))
  near(gapAt(15.75), gapAt(15) / 2, 5, 'the gap halfway')
  samePlace(lngLat(drawnAt(glide, after(16.5))), placeAt(report, after(16.5)))
})

test('a new plane, or one that turns up far away, is there at once', () => {
  samePlace(lngLat(drawnAt(nextGlide(undefined, plane(), after(5)), after(5))), placeAt(plane(), after(5)))

  const far = plane({ longitude: 95, lastContact: new Date(after(15)) })
  const glide = nextGlide(nextGlide(undefined, plane(), after(0)), far, after(15))
  samePlace(lngLat(drawnAt(glide, after(15))), [95, 23.8])
})

test('when the feeds are down, it goes to the position the server saved and stays there', () => {
  const saved = plane({ live: false })
  const glide = nextGlide(nextGlide(undefined, plane(), after(0)), saved, after(20))
  samePlace(lngLat(drawnAt(glide, after(20))), [90.4, 23.8])
  samePlace(lngLat(drawnAt(glide, after(40))), [90.4, 23.8])
})

test('a report that is no newer than the last one changes nothing', () => {
  const glide = nextGlide(undefined, plane({ lastContact: new Date(after(10)) }), after(11))
  assert.equal(nextGlide(glide, glide.report, after(12)), glide)
  assert.equal(nextGlide(glide, plane({ longitude: 90.3 }), after(12)), glide)
})

test('across the date line it takes the short way', () => {
  const before = nextGlide(undefined, plane({ longitude: 179.98 }), after(0))
  const glide = nextGlide(before, plane({ longitude: -179.96, lastContact: new Date(after(15)) }), after(15))
  for (const seconds of [15, 15.4, 15.8, 16.2, 17]) {
    const { longitude } = drawnAt(glide, after(seconds))
    assert.ok(Math.abs(longitude) > 179.9 && Math.abs(longitude) <= 180, `longitude ${longitude}`)
  }
})

test('its nose turns the short way as well', () => {
  const before = nextGlide(undefined, plane({ heading: 350 }), after(0))
  const glide = nextGlide(before, plane({ heading: 10, lastContact: new Date(after(5)) }), after(5))
  near(drawnAt(glide, after(5)).heading, -10, 1e-6, 'heading at first') // the same as 350
  near(drawnAt(glide, after(5.75)).heading, 0, 1e-6, 'heading halfway')
  near(drawnAt(glide, after(7)).heading, 10, 1e-6, 'heading at the end')
})

test('they are moved again when the fastest has flown half a pixel', () => {
  const glides = [plane({ speed: 100 }), plane({ speed: 250 })].map((report) => nextGlide(undefined, report, after(0)))
  near(msToNextStep(glides, after(1), 800), 1600, 1, 'the wait from far away')
  near(msToNextStep(glides, after(1), 140), 280, 1, 'the wait while following')
  assert.equal(msToNextStep(glides, after(1), 1), 50) // no more than 20 times a second
  assert.equal(msToNextStep(glides, after(1), 30000), 2000)
})

test('they are moved more often while closing a gap', () => {
  const report = plane({ latitude: 23.81, lastContact: new Date(after(15)) })
  const glide = nextGlide(nextGlide(undefined, plane(), after(0)), report, after(15))
  assert.ok(msToNextStep([glide], after(15), 800) < 400)
  near(msToNextStep([glide], after(17), 800), 1600, 1, 'the wait afterwards')
})

test('nothing is redrawn when nothing moves', () => {
  const parked = nextGlide(undefined, plane({ onGround: true }), after(0))
  assert.equal(msToNextStep([parked], after(1), 800), Infinity)
  assert.equal(msToNextStep([], after(1), 800), Infinity)
  const silent = nextGlide(undefined, plane(), after(0))
  assert.equal(msToNextStep([silent], after(61), 800), Infinity)
})

test('a plane that sends no heading stays where it was reported', () => {
  const lost = plane({ heading: null })
  samePlace(placeAt(lost, after(10)), [90.4, 23.8])
  assert.equal(drawnAt(nextGlide(undefined, lost, START), after(1)).heading, null)
})

test('a plane can stop sending its heading and start again', () => {
  const flying = nextGlide(undefined, plane(), START)
  const lost = nextGlide(flying, plane({ heading: null, lastContact: new Date(after(5)) }), after(5))
  assert.equal(drawnAt(lost, after(5)).heading, null)
  const back = nextGlide(lost, plane({ lastContact: new Date(after(10)) }), after(10))
  assert.equal(drawnAt(back, after(10)).heading, 90)
})
