import { test, before, after, beforeEach } from 'node:test'
import assert from 'node:assert/strict'
import { startServer, request } from './helpers.js'
import { prisma } from '../src/db.js'
import { recordPositions } from '../src/features/air/recorder.js'

const realFetch = globalThis.fetch
let calls // the addresses asked for in each request to the feed
let flying // what the fake feed says is broadcasting
// Requests to our own server go through; requests to the aircraft feeds are faked.
globalThis.fetch = (url, options) => {
  if (String(url).startsWith('http://127.0.0.1')) return realFetch(url, options)
  const asked = String(url).split('/hex/')[1].split(',')
  calls.push(asked)
  const ac = flying.filter((item) => asked.includes(item.hex.toUpperCase()))
  return Promise.resolve(new Response(JSON.stringify({ ac })))
}

// Addresses from a block no country has, so they never clash with real saved aircraft.
const ONE = 'FFFE01'
const TWO = 'FFFE02'
const plane = (hex, extra) => ({
  hex: hex.toLowerCase(), lat: 23.8, lon: 90.4, alt_geom: 10000, gs: 400, track: 90, seen_pos: 2, ...extra,
})

let server
let ana
let ben
const send = (method, path, body, cookie) => request(server.url, method, `/api/air/watchlist${path}`, body, cookie)
const watch = async (icao24, cookie = ana) => (await send('POST', '', { icao24 }, cookie)).body.entry
const signUp = async (email) =>
  (await request(server.url, 'POST', '/api/auth/signup', { name: 'Test', email, password: 'password123' })).cookie
const stored = (icao24) => prisma.airPosition.findMany({ where: { icao24 }, orderBy: { at: 'asc' } })
const clean = () => prisma.airPosition.deleteMany({ where: { icao24: { startsWith: 'FFF' } } })

before(async () => {
  server = await startServer()
  ana = await signUp('ana-history@test.local')
  ben = await signUp('ben-history@test.local')
})
after(async () => {
  globalThis.fetch = realFetch
  await clean()
  await server.close()
})
beforeEach(async () => {
  calls = []
  flying = []
  await clean()
  await prisma.airWatchlist.deleteMany({ where: { user: { is: { email: { endsWith: '@test.local' } } } } })
})

const timesAsked = (icao24) => calls.flat().filter((asked) => asked === icao24).length

test('records where a watched aircraft is, in metres and metres per second', async () => {
  await watch(ONE)
  flying = [plane(ONE)]
  const before = Date.now()
  await recordPositions()
  const [row] = await stored(ONE)
  assert.equal(row.latitude, 23.8)
  assert.equal(row.longitude, 90.4)
  assert.ok(Math.abs(row.altitude - 3048) < 0.01) // 10,000 ft
  assert.ok(Math.abs(row.speed - 205.78) < 0.01) // 400 knots
  assert.equal(row.heading, 90)
  assert.equal(row.onGround, false)
  // The time the aircraft was there (2 s ago), not the time we saved it.
  assert.ok(row.at.getTime() <= before && row.at.getTime() > before - 10000)
})

test('an aircraft two people watch is asked about and stored once', async () => {
  await watch(ONE)
  await watch(ONE, ben)
  flying = [plane(ONE, { lat: 24.1 })] // somewhere new, or the recorder would see no change
  await recordPositions()
  assert.equal(timesAsked(ONE), 1)
  assert.equal((await stored(ONE)).length, 1)
})

test('aircraft nobody watches are not recorded', async () => {
  await watch(ONE)
  flying = [plane(ONE), plane(TWO)]
  await recordPositions()
  assert.equal(timesAsked(TWO), 0)
  assert.equal((await stored(TWO)).length, 0)
})

test('a position that has not changed is not stored again', async () => {
  await watch(TWO)
  flying = [plane(TWO, { lat: 10, lon: 10 })]
  await recordPositions()
  await recordPositions()
  assert.equal((await stored(TWO)).length, 1)
  flying = [plane(TWO, { lat: 10.1, lon: 10, seen_pos: 0 })]
  await recordPositions()
  assert.equal((await stored(TWO)).length, 2)
})

test('an old position, or none at all, is skipped', async () => {
  await watch(ONE)
  await watch(TWO)
  flying = [plane(ONE, { seen_pos: 120 }), plane(TWO, { lat: undefined })]
  await recordPositions()
  assert.equal((await stored(ONE)).length + (await stored(TWO)).length, 0)
})

test('positions older than seven days are deleted', async () => {
  const daysAgo = (days) => new Date(Date.now() - days * 24 * 3600 * 1000)
  await prisma.airPosition.createMany({
    data: [8, 6].map((days) => ({ icao24: ONE, at: daysAgo(days), latitude: 1, longitude: 1 })),
  })
  await recordPositions()
  assert.equal((await stored(ONE)).length, 1)
})

test('a long list is asked about in groups of at most 150', async () => {
  const addresses = (start) => Array.from({ length: 90 }, (_, i) => (start + i).toString(16).toUpperCase())
  for (const [cookie, start] of [[ana, 0xfff100], [ben, 0xfff200]]) {
    const { id } = (await request(server.url, 'GET', '/api/auth/me', undefined, cookie)).body.user
    await prisma.airWatchlist.createMany({ data: addresses(start).map((icao24) => ({ userId: id, icao24 })) })
  }
  await recordPositions()
  assert.ok(calls.length >= 2)
  assert.ok(calls.every((asked) => asked.length <= 150))
  assert.ok([...addresses(0xfff100), ...addresses(0xfff200)].every((icao24) => timesAsked(icao24) === 1))
})

const history = (id, cookie) => send('GET', `/${id}/history`, undefined, cookie)
const minutesAgo = (minutes) => new Date(Math.floor(Date.now() / 1000) * 1000 - minutes * 60000)

test('history lists the positions of one of your aircraft, oldest first', async () => {
  const entry = await watch(ONE)
  const at = [minutesAgo(1), minutesAgo(3), minutesAgo(2), minutesAgo(8 * 24 * 60)]
  await prisma.airPosition.createMany({
    data: [
      ...at.map((time, i) => ({ icao24: ONE, at: time, latitude: i, longitude: 5, altitude: 100, speed: 50, heading: 10 })),
      { icao24: TWO, at: minutesAgo(1), latitude: 9, longitude: 9 },
    ],
  })
  const res = await history(entry.id, ana)
  assert.equal(res.status, 200)
  assert.deepEqual(res.body.points.map((point) => point.latitude), [1, 2, 0])
  assert.deepEqual(res.body.points[2], {
    at: at[0].toISOString(), latitude: 0, longitude: 5, altitude: 100, speed: 50, heading: 10, onGround: false,
  })
})

test('history needs a login, and only works for your own entries', async () => {
  const entry = await watch(ONE)
  assert.equal((await history(entry.id)).status, 401)
  assert.equal((await history(entry.id, ben)).status, 404)
  assert.equal((await history('abc', ana)).status, 404)
})
