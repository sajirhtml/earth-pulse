// Tests for the watchlist helpers. Run from the project root:
//   node --test "src/features/air/*.test.js"
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { addMissing, entryIdentity, entryTitle, flyingFirst, parseTags, watchStatus } from './watchlist.js'

test('tags are typed as one line separated by commas', () => {
  assert.deepEqual(parseTags(' family,  weekly , ,cargo,'), ['family', 'weekly', 'cargo'])
  assert.deepEqual(parseTags(''), [])
})

test('an entry is called by its nickname, else callsign, registration or ICAO address', () => {
  const entry = { nickname: "Dad's flight", callsign: 'BBC147', registration: 'S2-AFM', icao24: '702A1C' }
  assert.equal(entryTitle(entry), "Dad's flight")
  assert.equal(entryTitle({ ...entry, nickname: '' }), 'BBC147')
  assert.equal(entryTitle({ ...entry, nickname: '', callsign: '' }), 'S2-AFM')
  assert.equal(entryTitle({ ...entry, nickname: '', callsign: '', registration: '' }), '702A1C')
})

test('under its name are the callsign and registration, without repeating the name', () => {
  const entry = { nickname: "Dad's flight", callsign: 'BBC147', registration: 'S2-AFM', icao24: '702A1C' }
  assert.equal(entryIdentity(entry), 'BBC147 · S2-AFM')
  assert.equal(entryIdentity({ ...entry, nickname: '' }), 'S2-AFM') // it's already called BBC147
  assert.equal(entryIdentity({ ...entry, registration: '' }), 'BBC147 · 702A1C')
  assert.equal(entryIdentity(entry, { callsign: 'BBC148' }), 'BBC148 · S2-AFM') // what it flies as now
})

test('the home page lists what is flying first, then what is on the ground, then the quiet ones', () => {
  const entries = ['A', 'B', 'C', 'D', 'E'].map((icao24) => ({ icao24 }))
  const live = [{ icao24: 'E', onGround: false }, { icao24: 'B', onGround: true }, { icao24: 'D', onGround: false }]
  const rows = flyingFirst(entries, live)
  assert.deepEqual(rows.map(({ entry }) => entry.icao24), ['D', 'E', 'B', 'A', 'C'])
  assert.equal(rows[0].aircraft, live[2])
  assert.equal(rows[4].aircraft, undefined)
})

test('status is airborne, on the ground, or not broadcasting', () => {
  assert.equal(watchStatus({ onGround: false }, true).label, 'Airborne')
  assert.equal(watchStatus({ onGround: true }, true).label, 'On ground')
  assert.equal(watchStatus(undefined, true).label, 'Not broadcasting')
})

test('before the first answer from the feed the status is not guessed', () => {
  assert.equal(watchStatus(undefined, false).label, 'Checking…')
})

test('saved aircraft outside the view are added to the map once', () => {
  const inView = [{ icao24: 'A', altitude: 1 }]
  const saved = [{ icao24: 'A', altitude: 2 }, { icao24: 'B', altitude: 3 }]
  assert.deepEqual(addMissing(inView, saved), [{ icao24: 'A', altitude: 1 }, { icao24: 'B', altitude: 3 }])
  assert.equal(addMissing(inView, []), inView)
})
