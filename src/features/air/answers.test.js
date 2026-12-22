// Tests for reading the server's answers about aircraft. Run from the project root:
//   node --test "src/features/air/*.test.js"
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readAnswer } from './aircraft.js'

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

test('only live positions are marked as live', () => {
  assert.equal(readAnswer(text('a00006'), after(0)).aircraft[0].live, true)
  const saved = readAnswer(text('a00007', { stale: true, fetchedAt: new Date(after(-300)) }), after(0))
  assert.equal(saved.aircraft[0].live, false)
  assert.equal(saved.fetchedAt.getTime(), after(-300))
})
