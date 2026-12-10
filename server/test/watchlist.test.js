import { test, before, after, beforeEach } from 'node:test'
import assert from 'node:assert/strict'
import { startServer, request } from './helpers.js'
import { prisma } from '../src/db.js'

const realFetch = globalThis.fetch
let calls
// Requests to our own server go through; requests to the aircraft feeds are faked.
globalThis.fetch = (url, options) => {
  if (String(url).startsWith('http://127.0.0.1')) return realFetch(url, options)
  calls.push(String(url))
  return Promise.resolve(new Response(JSON.stringify({ ac: [{ hex: '702a1c' }] })))
}

let server
let ana // login cookies of two different users
let ben
const send = (method, path, body, cookie) => request(server.url, method, `/api/air/watchlist${path}`, body, cookie)
const signUp = async (email) =>
  (await request(server.url, 'POST', '/api/auth/signup', { name: 'Test', email, password: 'password123' })).cookie

before(async () => {
  server = await startServer()
  ana = await signUp('ana-watch@test.local')
  ben = await signUp('ben-watch@test.local')
})
after(() => { globalThis.fetch = realFetch; return server.close() })
beforeEach(async () => {
  calls = []
  await prisma.airWatchlist.deleteMany({ where: { user: { is: { email: { endsWith: '@test.local' } } } } })
})

const PLANE = { icao24: '702a1c', callsign: 'BBC147', registration: 'S2-AFM' }
const save = (extra, cookie = ana) => send('POST', '', { ...PLANE, ...extra }, cookie)

test('every watchlist address needs a login', async () => {
  for (const [method, path] of [['GET', ''], ['POST', ''], ['PUT', '/1'], ['DELETE', '/1'], ['GET', '/live']]) {
    assert.equal((await send(method, path, method === 'GET' ? undefined : PLANE)).status, 401, `${method} ${path}`)
  }
})

test('an aircraft can be saved with a nickname, notes and tags, then listed', async () => {
  const res = await save({ nickname: " Dad's flight ", notes: 'Lands Fridays', tags: ['family', 'weekly'] })
  assert.equal(res.status, 201)
  const { id, ...entry } = res.body.entry
  assert.equal(typeof id, 'number')
  assert.deepEqual(entry, {
    icao24: '702A1C',
    callsign: 'BBC147',
    registration: 'S2-AFM',
    nickname: "Dad's flight",
    notes: 'Lands Fridays',
    tags: ['family', 'weekly'],
  })
  const list = await send('GET', '', undefined, ana)
  assert.deepEqual(list.body.entries, [res.body.entry])
})

test('nickname, notes and tags are optional', async () => {
  const res = await send('POST', '', { icao24: 'ABC123' }, ana)
  assert.equal(res.status, 201)
  assert.deepEqual([res.body.entry.nickname, res.body.entry.notes, res.body.entry.tags], ['', '', []])
})

test('tags are trimmed, and empty or repeated ones are dropped', async () => {
  const res = await save({ tags: [' family ', '', 'Family', 'cargo'] })
  assert.deepEqual(res.body.entry.tags, ['family', 'cargo'])
})

test('an entry can be edited', async () => {
  const { entry } = (await save({ nickname: 'Old', tags: ['a'] })).body
  const res = await send('PUT', `/${entry.id}`, { nickname: 'New', notes: 'Changed', tags: [] }, ana)
  assert.equal(res.status, 200)
  assert.deepEqual(res.body.entry, { ...entry, nickname: 'New', notes: 'Changed', tags: [] })
})

test('an entry can be deleted', async () => {
  const { entry } = (await save()).body
  assert.equal((await send('DELETE', `/${entry.id}`, undefined, ana)).status, 204)
  assert.deepEqual((await send('GET', '', undefined, ana)).body.entries, [])
  assert.equal((await send('DELETE', `/${entry.id}`, undefined, ana)).status, 404)
})

test('the same aircraft cannot be saved twice, but two people can each save it', async () => {
  await save()
  assert.equal((await save()).status, 409)
  assert.equal((await save({}, ben)).status, 201)
})

test('nobody can see, edit or delete another person\'s entry', async () => {
  const { entry } = (await save({ nickname: 'Mine' })).body
  assert.deepEqual((await send('GET', '', undefined, ben)).body.entries, [])
  assert.equal((await send('PUT', `/${entry.id}`, { nickname: 'Stolen' }, ben)).status, 404)
  assert.equal((await send('DELETE', `/${entry.id}`, undefined, ben)).status, 404)
  assert.deepEqual((await send('GET', '', undefined, ana)).body.entries, [entry])
})

test('the request cannot choose the owner, and editing cannot change the aircraft', async () => {
  const other = (await request(server.url, 'GET', '/api/auth/me', undefined, ben)).body.user
  const { entry } = (await save({ userId: other.id })).body
  assert.deepEqual((await send('GET', '', undefined, ben)).body.entries, [])

  const res = await send('PUT', `/${entry.id}`, { nickname: 'x', icao24: 'FFFFFF', userId: other.id }, ana)
  assert.equal(res.body.entry.icao24, '702A1C')
  assert.deepEqual((await send('GET', '', undefined, ben)).body.entries, [])
})

test('bad input gets 400', async () => {
  const bad = [
    { icao24: 'nothex' },
    { icao24: undefined },
    { callsign: 'X'.repeat(11) },
    { registration: 'X'.repeat(13) },
    { nickname: 'X'.repeat(61) },
    { nickname: 5 },
    { notes: 'X'.repeat(1001) },
    { tags: 'family' },
    { tags: [5] },
    { tags: ['X'.repeat(21)] },
    { tags: ['a,b'] },
    { tags: ['1', '2', '3', '4', '5', '6', '7', '8', '9'] },
  ]
  for (const extra of bad) {
    assert.equal((await save(extra)).status, 400, JSON.stringify(extra))
  }
  const { entry } = (await save()).body
  assert.equal((await send('PUT', `/${entry.id}`, { nickname: 'X'.repeat(61) }, ana)).status, 400)
  assert.equal((await send('PUT', '/abc', { nickname: 'x' }, ana)).status, 404)
})

test('a watchlist holds at most 100 aircraft', async () => {
  const { id } = (await request(server.url, 'GET', '/api/auth/me', undefined, ana)).body.user
  await prisma.airWatchlist.createMany({
    data: Array.from({ length: 100 }, (_, i) => ({ userId: id, icao24: (0x100000 + i).toString(16).toUpperCase() })),
  })
  const res = await save()
  assert.equal(res.status, 400)
  assert.match(res.body.error, /100/)
})

test('live status asks the feed once for all of your own aircraft', async () => {
  await save()
  await send('POST', '', { icao24: '4070E3' }, ana)
  await send('POST', '', { icao24: '896615' }, ben)
  const res = await send('GET', '/live', undefined, ana)
  assert.deepEqual(res.body, { source: 'adsb.fi', aircraft: [{ hex: '702a1c' }] })
  assert.deepEqual(calls, ['https://opendata.adsb.fi/api/v2/hex/4070E3,702A1C'])
})

test('an empty watchlist has no live aircraft and does not ask the feed', async () => {
  const res = await send('GET', '/live', undefined, ana)
  assert.deepEqual(res.body, { source: null, aircraft: [] })
  assert.equal(calls.length, 0)
})
