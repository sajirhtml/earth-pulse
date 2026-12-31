// Tests for search and follow. Run from the project root:
//   node --test "src/features/air/*.test.js"
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { knownCallsign, toAircraft } from './aircraft.js'
import { countryOf } from './countries.js'
import { addRecent, matchAircraft } from './search.js'
import { TRAIL_MS, extendTrail } from './trail.js'
import { addMissing } from './watchlist.js'

const plane = (icao24, callsign, registration = '') => ({ icao24, callsign, registration })
const PLANES = [
  plane('702A1C', 'BBC412', 'S2-AHO'),
  plane('896615', 'UAE9825', 'A6-EFW'),
  plane('702B22', 'XBBC1', 'S2-AJA'),
  plane('06A087', 'QTR8G', 'A7-AHA'),
  plane('7020FF', 'BBC4', 'S2-AFM'),
]
const callsigns = (list) => list.map((item) => item.callsign)

test('part of a callsign matches, with exact and leading matches first', () => {
  assert.deepEqual(callsigns(matchAircraft(PLANES, 'bbc4')), ['BBC4', 'BBC412'])
  assert.deepEqual(callsigns(matchAircraft(PLANES, 'BBC')), ['BBC412', 'BBC4', 'XBBC1'])
})

test('part of an ICAO address or registration matches too', () => {
  assert.deepEqual(callsigns(matchAircraft(PLANES, '8966')), ['UAE9825'])
  assert.deepEqual(callsigns(matchAircraft(PLANES, 'a6-ef')), ['UAE9825'])
})

test('hyphens and spaces in what was typed do not matter', () => {
  assert.deepEqual(callsigns(matchAircraft(PLANES, 's2aho')), ['BBC412'])
  assert.deepEqual(callsigns(matchAircraft(PLANES, ' qtr 8g ')), ['QTR8G'])
})

test('fewer than two characters matches nothing', () => {
  assert.deepEqual(matchAircraft(PLANES, ''), [])
  assert.deepEqual(matchAircraft(PLANES, 'B'), [])
  assert.deepEqual(matchAircraft(PLANES, '- '), [])
})

test('worldwide results come first and nearby duplicates are dropped', () => {
  const fresh = { ...PLANES[1], callsign: 'UAE9825-NEW' }
  const combined = addMissing([fresh], [PLANES[1], PLANES[0]])
  assert.deepEqual(callsigns(combined), ['UAE9825-NEW', 'BBC412'])
})

test('aircraft from the feed keep their registration, so it can be searched', () => {
  assert.equal(toAircraft({ hex: '896615', r: 'A6-EFW', lat: 1, lon: 2 }).registration, 'A6-EFW')
  assert.equal(toAircraft({ hex: '896615', lat: 1, lon: 2 }).registration, '')
})

test('a missing callsign is shown as unknown, but never saved as if it were one', () => {
  const unnamed = toAircraft({ hex: '896615', lat: 1, lon: 2 })
  assert.equal(unnamed.callsign, 'Unknown callsign')
  assert.equal(knownCallsign(unnamed), '')
  assert.equal(knownCallsign(toAircraft({ hex: '896615', flight: 'UAE9825 ', lat: 1, lon: 2 })), 'UAE9825')
})

test('the country of registration comes from the ICAO address', () => {
  assert.equal(countryOf('702A1C'), 'Bangladesh')
  assert.equal(countryOf('896615'), 'United Arab Emirates') // A6-EFW
  assert.equal(countryOf('06A087'), 'Qatar') // A7-AHA
  assert.equal(countryOf('4070E3'), 'United Kingdom') // G-JZHO
  assert.equal(countryOf('a1b2c3'), 'United States')
})

test('an address outside every national block has no country', () => {
  assert.equal(countryOf('000001'), null)
  assert.equal(countryOf('F00001'), null) // temporary ICAO block
  assert.equal(countryOf('UNKNOWN'), null)
})

const START = Date.UTC(2026, 11, 10, 12, 0, 0)
const at = (seconds, longitude, latitude) => ({ longitude, latitude, lastContact: new Date(START + seconds * 1000) })

test('the trail grows as the aircraft moves', () => {
  let trail = extendTrail([], at(0, 90, 23), START)
  trail = extendTrail(trail, at(5, 90.1, 23.1), START + 5000)
  assert.deepEqual(trail.map((point) => point.position), [[90, 23], [90.1, 23.1]])
})

test('the same position, or an older one, adds nothing', () => {
  const trail = extendTrail([], at(10, 90, 23), START)
  assert.equal(extendTrail(trail, at(15, 90, 23), START), trail)
  assert.equal(extendTrail(trail, at(5, 89, 22), START), trail)
})

test('the trail forgets positions older than ten minutes', () => {
  let trail = extendTrail([], at(0, 90, 23), START)
  trail = extendTrail(trail, at(300, 91, 23), START + 300000)
  trail = extendTrail(trail, at(660, 92, 23), START + 660000)
  assert.equal(TRAIL_MS, 600000)
  assert.deepEqual(trail.map((point) => point.position[0]), [91, 92])
})

test('the trail always has where the aircraft was last seen, even from a position saved long ago', () => {
  const trail = extendTrail([], at(-3600, 90, 23), START)
  assert.deepEqual(trail.map((point) => point.position), [[90, 23]])
})

test('crossing the date line does not draw the trail the long way round', () => {
  let trail = extendTrail([], at(0, 179.9, 10), START)
  trail = extendTrail(trail, at(5, -179.9, 10), START + 5000)
  assert.ok(Math.abs(trail[1].position[0] - 180.1) < 1e-9)
})

test('recent searches keep the newest three, without repeats', () => {
  let recent = []
  for (const item of PLANES.slice(0, 4)) recent = addRecent(recent, item)
  recent = addRecent(recent, PLANES[2])
  assert.deepEqual(callsigns(recent), ['XBBC1', 'QTR8G', 'UAE9825'])
  assert.deepEqual(Object.keys(recent[0]).sort(), ['callsign', 'icao24', 'registration'])
})

test('a plane without a callsign is not found by the words shown instead of one', () => {
  const nameless = toAircraft({ hex: '702003', lat: 24, lon: 91 })
  assert.deepEqual(matchAircraft([nameless], 'CAL'), [])
  assert.deepEqual(matchAircraft([nameless], '7020'), [nameless])
})

test('a heading the plane does not send stays unknown', () => {
  assert.equal(toAircraft({ hex: '702004', lat: 24, lon: 90, alt_baro: 'ground', gs: 0 }).heading, null)
  assert.equal(toAircraft({ hex: '702004', lat: 24, lon: 90, track: 0 }).heading, 0)
})
