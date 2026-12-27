// Tests for reading the server's answers about aircraft. Run from the project root:
//   node --test "src/features/air/*.test.js"
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { fetchOneAircraft, readAnswer } from './aircraft.js'
import { drawnAt, nextGlide } from './glide.js'

const NOW = Date.UTC(2026, 11, 23, 12, 0, 0)
const after = (seconds) => NOW + seconds * 1000
const text = (hex, extra) =>
  JSON.stringify({ source: 'adsb.fi', aircraft: [{ hex, lat: 23.8, lon: 90.4, gs: 480, track: 90, seen_pos: 2 }], ...extra })

test('an answer the server repeats keeps the times it had at first', () => {
  const first = readAnswer(text('a00001'), after(0))
  const again = readAnswer(text('a00001'), after(12))
  assert.equal(again.aircraft[0].lastContact.getTime(), after(-2)) // not 12 seconds newer
  assert.equal(again.receivedAt.getTime(), after(0))
  assert.equal(again.aircraft, first.aircraft)
})

test('so does one that comes back after another area', () => {
  readAnswer(text('a00002'), after(0))
  readAnswer(text('a00003'), after(4))
  assert.equal(readAnswer(text('a00002'), after(8)).aircraft[0].lastContact.getTime(), after(-2))
})

test('a new answer gets its own times', () => {
  readAnswer(text('a00004'), after(0))
  const next = readAnswer(text('a00005'), after(15))
  assert.equal(next.aircraft[0].lastContact.getTime(), after(13))
  assert.equal(next.receivedAt.getTime(), after(15))
})

test('two empty answers look the same, but the server never repeats one for longer than 15 seconds', () => {
  const nothing = JSON.stringify({ source: 'adsb.fi', aircraft: [] })
  readAnswer(nothing, after(0))
  assert.equal(readAnswer(nothing, after(15)).receivedAt.getTime(), after(15))
})

// Someone else asked first, so the first answer this browser gets can already be old.
async function answerOfAge(hex, ageMs, lon = 90.4) {
  const realFetch = globalThis.fetch
  const body = JSON.stringify({ source: 'adsb.fi', aircraft: [{ hex, lat: 23.8, lon, gs: 480, track: 90, seen_pos: 2 }] })
  globalThis.fetch = async () => new Response(body, { headers: ageMs == null ? {} : { 'X-Answer-Age': String(ageMs) } })
  try {
    return await fetchOneAircraft(hex, new AbortController().signal)
  } finally {
    globalThis.fetch = realFetch
  }
}
const secondsSince = (date) => (Date.now() - date.getTime()) / 1000
const near = (actual, expected) => assert.ok(Math.abs(actual - expected) < 1, `${actual}, expected about ${expected}`)

test('an answer the server already had counts from when the server got it', async () => {
  const { aircraft: [plane], receivedAt } = await answerOfAge('a00008', 12000)
  near(secondsSince(plane.lastContact), 14) // seen 2 s before an answer that is 12 s old
  near(secondsSince(receivedAt), 12)
})

test('an answer without an age is a new one', async () => {
  near(secondsSince((await answerOfAge('a00009', null)).aircraft[0].lastContact), 2)
})

test('an older answer does not pull a plane back', async () => {
  const { aircraft: [newer] } = await answerOfAge('a00010', 0, 90.43)
  const { aircraft: [older] } = await answerOfAge('a00010', 12000, 90.4) // from another area's answer
  const now = Date.now()
  const glide = nextGlide(undefined, newer, now)
  const later = now + 2000
  assert.equal(drawnAt(nextGlide(glide, older, now), later).longitude, drawnAt(glide, later).longitude)
})

test('only live positions are marked as live', () => {
  assert.equal(readAnswer(text('a00006'), after(0)).aircraft[0].live, true)
  const saved = readAnswer(text('a00007', { stale: true, fetchedAt: new Date(after(-300)) }), after(0))
  assert.equal(saved.aircraft[0].live, false)
  assert.equal(saved.fetchedAt.getTime(), after(-300))
})
