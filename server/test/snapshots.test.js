import { test, before, after, beforeEach } from 'node:test'
import assert from 'node:assert/strict'
import { startServer, request } from './helpers.js'
import { prisma } from '../src/db.js'
import { deleteOldSnapshots, saveSnapshot } from '../src/features/air/snapshots.js'

const realFetch = globalThis.fetch
let upstream
// Requests to our own server go through; requests to the aircraft feeds are faked.
globalThis.fetch = (url, options) =>
  String(url).startsWith('http://127.0.0.1') ? realFetch(url, options) : upstream(String(url))
const answer = (body) => Promise.resolve(new Response(JSON.stringify(body)))
const feedsDown = () => Promise.reject(new Error('offline'))

// Out in the Southern Ocean, where no real snapshot would be. Each test uses its own centre,
// so the server's in-memory cache from one test doesn't answer for another.
const LON = -150.5
const TEST_AREAS = { longitude: LON, latitude: { lte: -50 } }
const removeTestSnapshots = () => prisma.airSnapshot.deleteMany({ where: TEST_AREAS })

let server
before(async () => {
  server = await startServer()
  await removeTestSnapshots()
})
after(async () => {
  globalThis.fetch = realFetch
  await removeTestSnapshots()
  return server.close()
})
beforeEach(() => { upstream = feedsDown })

const get = (lat, radius) => request(server.url, 'GET', `/api/air/aircraft?lat=${lat}&lon=${LON}&radius=${radius}`)
const MINUTE = 60 * 1000

function saveRow(latitude, radius, aircraft, ageMs) {
  return prisma.airSnapshot.create({
    data: { latitude, longitude: LON, radius, source: 'adsb.fi', aircraft, fetchedAt: new Date(Date.now() - ageMs) },
  })
}

test('a live answer is saved, keeping only aircraft with a position and the fields the app reads', async () => {
  upstream = () => answer({
    aircraft: [
      { hex: 'abc123', flight: 'TEST1 ', lat: -55.2, lon: -150.1, gs: 420, seen: 2, rssi: -20, messages: 9000 },
      { hex: 'def456' }, // no position
    ],
  })
  const live = await get(-55.5, 100)
  assert.equal(live.status, 200)
  assert.equal(live.body.stale, undefined)

  // lat -55.5 and radius 100 become the shared circle -55.5, -150.5, 125. The answer is sent
  // without waiting for the save, so wait for the row to appear.
  const where = { latitude_longitude_radius: { latitude: -55.5, longitude: LON, radius: 125 } }
  let row = null
  for (let tries = 0; !row && tries < 40; tries++) {
    row = await prisma.airSnapshot.findUnique({ where })
    if (!row) await new Promise((resolve) => setTimeout(resolve, 50))
  }
  assert.equal(row.source, 'adsb.fi')
  assert.deepEqual(row.aircraft, [{ hex: 'abc123', flight: 'TEST1 ', lat: -55.2, lon: -150.1, gs: 420, seen: 2 }])
})

test('when both feeds fail, the saved answer is sent, marked stale, with its age added', async () => {
  await saveRow(-56.5, 125, [{ hex: 'abc123', lat: -56.2, lon: -150.1, seen: 2, seen_pos: 1 }], 5 * MINUTE)
  const res = await get(-56.5, 100)
  assert.equal(res.status, 200)
  assert.equal(res.body.stale, true)
  assert.equal(res.body.source, 'adsb.fi')
  assert.ok(Date.now() - Date.parse(res.body.fetchedAt) >= 5 * MINUTE)
  const [plane] = res.body.aircraft
  // Seen 2 s before a snapshot taken 5 minutes ago: about 302 s ago now.
  assert.ok(plane.seen >= 302 && plane.seen < 312, `seen ${plane.seen}`)
  assert.ok(plane.seen_pos >= 301 && plane.seen_pos < 311, `seen_pos ${plane.seen_pos}`)
})

test('a saved area near the view stands in for it, the closest one first', async () => {
  // Views are centred on a half-degree grid, so a saved area is often a little off-centre.
  await saveRow(-57.5, 250, [{ hex: 'far', lat: -57, lon: -150 }], MINUTE) // same centre as the next view
  await saveRow(-58, 125, [{ hex: 'near', lat: -58, lon: -150 }], MINUTE) // 30 nm south
  assert.equal((await get(-57.5, 100)).body.aircraft[0].hex, 'far')
  assert.equal((await get(-58, 100)).body.aircraft[0].hex, 'near')
})

test('a saved area whose centre is outside the view is not used', async () => {
  await saveRow(-59, 125, [{ hex: 'abc123', lat: -59, lon: -150.5 }], MINUTE)
  // A view at -61.5 with radius 75 nm reaches only about 1.25 degrees north: not to -59.
  const res = await get(-61.5, 40)
  assert.equal(res.status, 502)
})

test('the newest saved answer is used when two are as close', async () => {
  await saveRow(-62.5, 125, [{ hex: 'old', lat: -62, lon: -150 }], 30 * MINUTE)
  await saveRow(-62.5, 250, [{ hex: 'new', lat: -62, lon: -150 }], 2 * MINUTE)
  assert.equal((await get(-62.5, 100)).body.aircraft[0].hex, 'new')
})

test('snapshots over a day old are not used, and the recorder deletes them', async () => {
  await saveRow(-66.5, 125, [{ hex: 'abc123', lat: -66.2, lon: -150.1 }], 25 * 60 * MINUTE)
  assert.equal((await get(-66.5, 100)).status, 502)
  await deleteOldSnapshots()
  assert.equal(await prisma.airSnapshot.count({ where: { latitude: -66.5, longitude: LON } }), 0)
})

test('a new answer for an area replaces the saved one instead of adding a row', async () => {
  const circle = [-70.5, LON, 125]
  await saveSnapshot(circle, { source: 'adsb.fi', aircraft: [{ hex: 'first', lat: -60.2, lon: -150.1 }] })
  await saveSnapshot(circle, { source: 'adsb.lol', aircraft: [{ hex: 'second', lat: -60.2, lon: -150.1 }] })
  const rows = await prisma.airSnapshot.findMany({ where: { latitude: -70.5, longitude: LON } })
  assert.equal(rows.length, 1)
  assert.equal(rows[0].source, 'adsb.lol')
  assert.equal(rows[0].aircraft[0].hex, 'second')
})

const snapshot = (query) => request(server.url, 'GET', `/api/air/snapshot?${query}`)

test('the snapshot address sends the saved positions without asking the feeds', async () => {
  let asked = false
  upstream = () => { asked = true; return feedsDown() }
  await saveRow(-72.5, 125, [{ hex: 'abc123', lat: -72.2, lon: -150.1, seen: 2 }], 3 * MINUTE)
  const res = await snapshot(`lat=-72.5&lon=${LON}&radius=100`)
  assert.equal(res.status, 200)
  assert.equal(res.body.stale, true)
  assert.equal(res.body.source, 'adsb.fi')
  assert.equal(res.body.aircraft[0].hex, 'abc123')
  assert.ok(res.body.aircraft[0].seen >= 182) // 2 s + the snapshot's 3 minutes
  assert.equal(asked, false)
})

test('the snapshot address says 404 when nothing is saved for the area', async () => {
  const res = await snapshot(`lat=-80.5&lon=${LON}&radius=100`)
  assert.equal(res.status, 404)
  assert.match(res.body.error, /No saved positions/)
})

test('the snapshot address needs a valid lat, lon and radius', async () => {
  for (const query of ['', 'lat=abc&lon=1&radius=10', 'lat=1&lon=1&radius=0', 'lat=91&lon=1&radius=10', 'lat=1&lon=1&radius=251']) {
    assert.equal((await snapshot(query)).status, 400, query)
  }
})
