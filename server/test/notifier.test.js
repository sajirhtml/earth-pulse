import { test, before, after, beforeEach } from 'node:test'
import assert from 'node:assert/strict'
import { startServer, request } from './helpers.js'
import { prisma } from '../src/db.js'
import { recordPositions } from '../src/features/air/recorder.js'
import { becameActive } from '../src/features/air/notifier.js'

const realFetch = globalThis.fetch
let flying // what the fake feed says is broadcasting
// Requests to our own server go through; requests to the aircraft feeds are faked.
globalThis.fetch = (url, options) => {
  if (String(url).startsWith('http://127.0.0.1')) return realFetch(url, options)
  const asked = String(url).split('/hex/')[1]?.split(',') ?? []
  const ac = flying.filter((item) => asked.includes(item.hex.toUpperCase()))
  return Promise.resolve(new Response(JSON.stringify({ ac })))
}

let server
let ana
let ben
const send = (method, path, body, cookie) => request(server.url, method, `/api/air${path}`, body, cookie)
const signUp = async (email) =>
  (await request(server.url, 'POST', '/api/auth/signup', { name: 'Test', email, password: 'password123' })).cookie
const watch = async (icao24, cookie = ana, nickname = '') =>
  (await send('POST', '/watchlist', { icao24, nickname }, cookie)).body.entry
const notifications = async (cookie = ana) =>
  (await request(server.url, 'GET', '/api/notifications', undefined, cookie)).body.notifications
const plane = (hex, extra) => ({ hex: hex.toLowerCase(), lat: 23.8, lon: 90.4, alt_geom: 10000, seen_pos: 2, ...extra })

before(async () => {
  server = await startServer()
  ana = await signUp('ana-notifier@test.local')
  ben = await signUp('ben-notifier@test.local')
})
after(async () => {
  globalThis.fetch = realFetch
  await prisma.airPosition.deleteMany({ where: { icao24: { startsWith: 'FFD' } } })
  await server.close()
})
beforeEach(async () => {
  flying = []
  const mine = { user: { is: { email: { endsWith: '@test.local' } } } }
  await prisma.airWatchlist.deleteMany({ where: mine })
  await prisma.notification.deleteMany({ where: mine })
})

// When is an aircraft "becoming active"? One check a minute, as the recorder does.
// The server remembers each aircraft, so every test uses its own address.
const MINUTE = 60 * 1000
function checks(icao24) {
  let now = 1_000_000_000_000
  // Checks once a minute for `minutes`, and returns how many times it "became active".
  const run = (minutes, broadcasting) => {
    let times = 0
    for (let i = 0; i < minutes; i += 1) {
      now += MINUTE
      if (becameActive(icao24, broadcasting, now)) times += 1
    }
    return times
  }
  run.skip = (minutes) => (now += minutes * MINUTE)
  return run
}

test('an aircraft already broadcasting when we first look is not news', () => {
  const run = checks('FFD001')
  assert.equal(run(5, true), 0)
})

test('one we have heard nothing from for 20 minutes is news when it appears, once', () => {
  const run = checks('FFD002')
  assert.equal(run(21, false), 0)
  assert.equal(run(10, true), 1)
})

test('a brief dropout just after the server starts is not news', () => {
  const run = checks('FFD006')
  run(1, false)
  assert.equal(run(5, true), 0)
})

test('a signal lost for under 20 minutes is not news when it comes back', () => {
  const run = checks('FFD003')
  run(5, true)
  assert.equal(run(18, false), 0)
  assert.equal(run(5, true), 0)
})

test('after 20 minutes of silence it is news again', () => {
  const run = checks('FFD004')
  run(5, true)
  assert.equal(run(20, false), 0)
  assert.equal(run(5, true), 1)
})

test('if the server was not looking for a while, it cannot claim something changed', () => {
  const run = checks('FFD005')
  run(3, false)
  run.skip(30) // switched off, or the feeds were down
  assert.equal(run(5, true), 0)
})

// The whole path: the recorder's round, the database and the URLs.
// As if the server had been checking for the past 24 minutes and heard nothing.
function silentForAWhile(icao24) {
  for (let minutes = 24; minutes > 0; minutes -= 4) becameActive(icao24, false, Date.now() - minutes * MINUTE)
}

test('everyone watching an aircraft is told when it starts broadcasting', async () => {
  await watch('FFD010', ana, "Dad's flight")
  await watch('FFD010', ben)
  silentForAWhile('FFD010')
  await recordPositions()
  assert.deepEqual(await notifications(), [])

  flying = [plane('FFD010')]
  await recordPositions()
  await recordPositions()

  const [mine, ...rest] = await notifications()
  assert.equal(rest.length, 0, 'told once, not every minute')
  assert.equal(mine.module, 'air')
  assert.equal(mine.title, "Dad's flight is active")
  assert.equal(mine.body, 'In the air')
  assert.equal(mine.target, 'FFD010')
  assert.equal((await notifications(ben))[0].title, 'FFD010 is active', 'each person sees their own name for it')
})

test('a parked aircraft that switches on counts too', async () => {
  await watch('FFD011')
  silentForAWhile('FFD011')
  flying = [plane('FFD011', { alt_geom: undefined, alt_baro: 'ground' })]
  await recordPositions()
  assert.equal((await notifications())[0].body, 'On the ground')
})

// Gives `cookie` one notification for a fresh aircraft.
async function notify(icao24, cookie = ana) {
  await watch(icao24, cookie)
  silentForAWhile(icao24)
  flying = [plane(icao24)]
  await recordPositions()
  return (await notifications(cookie))[0]
}

test('removing an aircraft from the watchlist removes its notifications, and only those', async () => {
  await watch('FFD013', ben) // told at the same moment as ana
  await notify('FFD013')
  await notify('FFD012')
  const entries = (await send('GET', '/watchlist', undefined, ana)).body.entries
  await send('DELETE', `/watchlist/${entries.find((entry) => entry.icao24 === 'FFD013').id}`, undefined, ana)
  assert.deepEqual((await notifications()).map((note) => note.target), ['FFD012'])
  assert.equal((await notifications(ben)).length, 1)
})
