import { test, before, after, beforeEach } from 'node:test'
import assert from 'node:assert/strict'
import { addAccount, startServer, request } from './helpers.js'
import { prisma } from '../src/db.js'

let server
let ana
let ben

const send = (method, path, body, cookie) => request(server.url, method, `/api/water/watchlist${path}`, body, cookie)

before(async () => {
  server = await startServer()
  ana = await addAccount(server, 'water-watch-ana')
  ben = await addAccount(server, 'water-watch-ben')
})
after(() => server.close())
beforeEach(() => prisma.waterWatchlist.deleteMany({ where: { userId: { in: [ana.id, ben.id] } } }))

test('water watchlist routes require login', async () => {
  assert.equal((await send('GET', '')).status, 401)
  assert.equal((await send('POST', '', { mmsi: '123456789' })).status, 401)
})

test('users can save vessels with notes and edit or delete their own entries', async () => {
  const created = await send('POST', '', { mmsi: '123456789', name: 'North Star', notes: 'Often visits the port.' }, ana.cookie)
  assert.equal(created.status, 201)
  assert.equal(created.body.entry.name, 'North Star')
  assert.equal(created.body.entry.notes, 'Often visits the port.')
  const { id } = created.body.entry

  assert.deepEqual((await send('GET', '', undefined, ana.cookie)).body.entries, [created.body.entry])
  assert.deepEqual((await send('GET', '', undefined, ben.cookie)).body.entries, [])
  assert.equal((await send('PUT', `/${id}`, { name: 'Night Star', notes: 'Changed note.' }, ben.cookie)).status, 404)

  const updated = await send('PUT', `/${id}`, { name: 'Night Star', notes: 'Changed note.' }, ana.cookie)
  assert.equal(updated.status, 200)
  assert.equal(updated.body.entry.mmsi, '123456789')
  assert.equal(updated.body.entry.notes, 'Changed note.')
  assert.equal((await send('DELETE', `/${id}`, undefined, ben.cookie)).status, 404)
  assert.equal((await send('DELETE', `/${id}`, undefined, ana.cookie)).status, 204)
})

test('watchlist validates MMSIs, rejects duplicates, and has a 100-vessel limit', async () => {
  assert.equal((await send('POST', '', { mmsi: 'bad' }, ana.cookie)).status, 400)
  assert.equal((await send('POST', '', { mmsi: '123456789', notes: 42 }, ana.cookie)).status, 400)
  const first = await send('POST', '', { mmsi: '123456789' }, ana.cookie)
  assert.equal((await send('POST', '', { mmsi: '123456789' }, ana.cookie)).status, 409)
  assert.equal((await send('PUT', `/${first.body.entry.id}`, { notes: 'x'.repeat(1001) }, ana.cookie)).status, 400)

  await prisma.waterWatchlist.createMany({
    data: Array.from({ length: 99 }, (_, index) => ({
      userId: ana.id,
      mmsi: String(200000000 + index),
    })),
  })
  assert.equal((await send('POST', '', { mmsi: '999999999' }, ana.cookie)).status, 400)
})
