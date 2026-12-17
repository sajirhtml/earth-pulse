import { test, before, after, beforeEach } from 'node:test'
import assert from 'node:assert/strict'
import { startServer, request } from './helpers.js'
import { prisma } from '../src/db.js'

let server
let ana // login cookies of two different users
let ben
const send = (method, path, body, cookie) => request(server.url, method, `/api/air/searches${path}`, body, cookie)
const signUp = async (email) =>
  (await request(server.url, 'POST', '/api/auth/signup', { name: 'Test', email, password: 'password123' })).cookie
const planes = (res) => res.body.searches.map((search) => search.callsign)

before(async () => {
  server = await startServer()
  ana = await signUp('ana-search@test.local')
  ben = await signUp('ben-search@test.local')
})
after(() => server.close())
beforeEach(() =>
  prisma.airRecentSearch.deleteMany({ where: { user: { is: { email: { endsWith: '@test.local' } } } } }))

const PLANES = [
  { icao24: '702a1c', callsign: 'BBC412', registration: 'S2-AHO' },
  { icao24: '06a0af', callsign: 'QTR8G', registration: 'A7-BAC' },
  { icao24: '896471', callsign: 'UAE9825', registration: 'A6-EFW' },
  { icao24: 'a1b2c3', callsign: 'XBBC1', registration: '' },
]

test('every recent-search address needs a login', async () => {
  for (const [method, path] of [['GET', ''], ['POST', ''], ['DELETE', ''], ['DELETE', '/1']]) {
    assert.equal((await send(method, path, method === 'POST' ? PLANES[0] : undefined)).status, 401, `${method} ${path}`)
  }
})

test('a picked flight is saved, then listed', async () => {
  const res = await send('POST', '', PLANES[0], ana)
  assert.equal(res.status, 201)
  const { id, ...search } = res.body.search
  assert.equal(typeof id, 'number')
  assert.deepEqual(search, { icao24: '702A1C', callsign: 'BBC412', registration: 'S2-AHO' })
  assert.deepEqual((await send('GET', '', undefined, ana)).body.searches, [res.body.search])
})

test('newest first, picking one again moves it to the front, and only three are kept', async () => {
  for (const plane of PLANES.slice(0, 3)) await send('POST', '', plane, ana)
  assert.deepEqual(planes(await send('GET', '', undefined, ana)), ['UAE9825', 'QTR8G', 'BBC412'])

  await send('POST', '', PLANES[0], ana)
  assert.deepEqual(planes(await send('GET', '', undefined, ana)), ['BBC412', 'UAE9825', 'QTR8G'])

  await send('POST', '', PLANES[3], ana)
  assert.deepEqual(planes(await send('GET', '', undefined, ana)), ['XBBC1', 'BBC412', 'UAE9825'])
  assert.equal(await prisma.airRecentSearch.count({ where: { user: { email: 'ana-search@test.local' } } }), 3)
})

test('nobody sees or removes another person\'s searches', async () => {
  const mine = await send('POST', '', PLANES[0], ana)
  assert.deepEqual((await send('GET', '', undefined, ben)).body.searches, [])
  assert.equal((await send('DELETE', `/${mine.body.search.id}`, undefined, ben)).status, 404)
  await send('DELETE', '', undefined, ben)
  assert.equal((await send('GET', '', undefined, ana)).body.searches.length, 1)
})

test('one search can be forgotten, or all of them', async () => {
  const first = await send('POST', '', PLANES[0], ana)
  await send('POST', '', PLANES[1], ana)
  assert.equal((await send('DELETE', `/${first.body.search.id}`, undefined, ana)).status, 204)
  assert.deepEqual(planes(await send('GET', '', undefined, ana)), ['QTR8G'])
  assert.equal((await send('DELETE', `/${first.body.search.id}`, undefined, ana)).status, 404)
  assert.equal((await send('DELETE', '/abc', undefined, ana)).status, 404)

  assert.equal((await send('DELETE', '', undefined, ana)).status, 204)
  assert.deepEqual((await send('GET', '', undefined, ana)).body.searches, [])
})

test('bad input gets 400, and the request cannot choose the owner', async () => {
  for (const body of [{}, { icao24: 'xyz' }, { icao24: '702a1c', callsign: 'TOOLONGCALLSIGN' }, { icao24: '702a1c', registration: 5 }]) {
    assert.equal((await send('POST', '', body, ana)).status, 400, JSON.stringify(body))
  }
  await send('POST', '', { ...PLANES[0], userId: 1 }, ana)
  assert.deepEqual((await send('GET', '', undefined, ben)).body.searches, [])
  assert.equal((await send('GET', '', undefined, ana)).body.searches.length, 1)
})
