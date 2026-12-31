// Tests for showing the positions the server saved when the feeds are down. Run from the project root:
//   node --test "src/features/air/*.test.js"
import { test, afterEach } from 'node:test'
import assert from 'node:assert/strict'
import { fetchAircraft, outageMessage, savedPositionsMessage } from './aircraft.js'

const realFetch = globalThis.fetch
afterEach(() => { globalThis.fetch = realFetch })

const reply = (body) => { globalThis.fetch = async () => new Response(JSON.stringify(body)) }
const query = { lat: 23.8, lon: 90.4, radiusNm: 100 }
const MINUTE = 60 * 1000

test('a live answer is not stale', async () => {
  reply({ source: 'adsb.fi', aircraft: [{ hex: 'abc123', lat: 23.7, lon: 90.3, seen: 1 }] })
  const answer = await fetchAircraft(query, new AbortController().signal)
  assert.equal(answer.stale, false)
  assert.equal(answer.fetchedAt, null)
  assert.equal(answer.aircraft.length, 1)
})

test('a saved answer is marked stale, with when it was live, and keeps true last-contact times', async () => {
  const fetchedAt = new Date(Date.now() - 6 * MINUTE)
  // The server has already aged "seen" by the snapshot's age: 2 s before it, plus 6 minutes.
  reply({ source: 'adsb.fi', stale: true, fetchedAt, aircraft: [{ hex: 'abc123', lat: 23.7, lon: 90.3, seen: 362 }] })
  const answer = await fetchAircraft(query, new AbortController().signal)
  assert.equal(answer.stale, true)
  assert.equal(answer.fetchedAt.getTime(), fetchedAt.getTime())
  const [plane] = answer.aircraft
  assert.equal(plane.icao24, 'ABC123')
  const secondsAgo = (Date.now() - plane.lastContact.getTime()) / 1000
  assert.ok(Math.abs(secondsAgo - 362) < 2, `last contact ${secondsAgo} s ago`)
})

test('the notice says how old the saved positions are', () => {
  const now = Date.UTC(2026, 11, 17, 12, 0, 0)
  const ago = (ms) => savedPositionsMessage(new Date(now - ms), now)
  assert.equal(ago(20 * 1000), 'Live air feed unavailable, showing positions from less than a minute ago')
  assert.equal(ago(MINUTE), 'Live air feed unavailable, showing positions from 1 min ago')
  assert.equal(ago(59 * MINUTE), 'Live air feed unavailable, showing positions from 59 min ago')
  assert.equal(ago(150 * MINUTE), 'Live air feed unavailable, showing positions from 2 h ago')
})

test('real planes that stay on the map during an outage are not called demo traffic', () => {
  const now = Date.UTC(2026, 11, 31, 12, 0, 0)
  assert.equal(outageMessage(new Date(now - 3 * MINUTE), now), 'Live air feed unavailable, showing positions from 3 min ago')
  assert.equal(outageMessage(null, now), 'Live air feed unavailable, showing demo traffic')
})
