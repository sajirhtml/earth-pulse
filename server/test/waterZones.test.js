import { test, before, after, beforeEach } from 'node:test'
import assert from 'node:assert/strict'
import { startServer, request } from './helpers.js'
import { prisma } from '../src/db.js'

let server
let ana
let ben

const send = (method, path, body, cookie) => request(server.url, method, `/api/water/zones${path}`, body, cookie)
const signUp = async (email) =>
  (await request(server.url, 'POST', '/api/auth/signup', { name: 'Test', email, password: 'password123' })).cookie

before(async () => {
  server = await startServer()
  ana = await signUp('ana-water-zones@test.local')
  ben = await signUp('ben-water-zones@test.local')
})
after(() => server.close())
beforeEach(() => prisma.waterZone.deleteMany({ where: { user: { is: { email: { endsWith: '@test.local' } } } } }))

const SHAPE = [[24, 60], [25, 60], [25, 61]]

test('zone routes require login', async () => {
  assert.equal((await send('GET', '', undefined)).status, 401)
  assert.equal((await send('POST', '', { name: 'Port', corners: SHAPE })).status, 401)
})

test('users can create, list, rename and redraw their own zones', async () => {
  const created = await send('POST', '', { name: ' Helsinki port ', corners: SHAPE }, ana)
  assert.equal(created.status, 201)
  assert.deepEqual(created.body.zone.name, 'Helsinki port')
  assert.deepEqual(created.body.zone.corners, SHAPE)

  const { id } = created.body.zone
  const updatedCorners = [[23, 60], [24, 60], [24, 61]]
  const updated = await send('PUT', `/${id}`, { name: 'West harbor', corners: updatedCorners }, ana)
  assert.equal(updated.status, 200)
  assert.equal(updated.body.zone.name, 'West harbor')
  assert.deepEqual(updated.body.zone.corners, updatedCorners)
  assert.deepEqual((await send('GET', '', undefined, ana)).body.zones, [updated.body.zone])
})

test('zone ownership cannot be read, changed, or deleted by another user', async () => {
  const created = await send('POST', '', { name: 'My port', corners: SHAPE, userId: 999 }, ana)
  const { id } = created.body.zone
  assert.deepEqual((await send('GET', '', undefined, ben)).body.zones, [])
  assert.equal((await send('PUT', `/${id}`, { name: 'Stolen', corners: SHAPE }, ben)).status, 404)
  assert.equal((await send('DELETE', `/${id}`, undefined, ben)).status, 404)
  assert.equal((await send('DELETE', `/${id}`, undefined, ana)).status, 204)
})

test('each person can save at most five zones', async () => {
  for (let index = 0; index < 5; index += 1) {
    const response = await send('POST', '', { name: `Port ${index}`, corners: SHAPE }, ana)
    assert.equal(response.status, 201)
  }
  assert.equal(
    (await send('POST', '', { name: 'Sixth port', corners: SHAPE }, ana)).status,
    400,
  )

  assert.equal((await send('POST', '', { name: 'Ben port', corners: SHAPE }, ben)).status, 201)
})

test('zone names and polygon corners are validated for create and update', async () => {
  const invalid = [
    { name: '', corners: SHAPE },
    { name: 'x'.repeat(41), corners: SHAPE },
    { name: 'Line', corners: [[24, 60], [25, 60]] },
    { name: 'Repeated', corners: [[24, 60], [24, 60], [24, 60]] },
    { name: 'Bad coordinate', corners: [[181, 60], [25, 60], [25, 61]] },
    { name: 'Not a number', corners: [[24, 60], ['25', 60], [25, 61]] },
    { name: 'Too many', corners: Array.from({ length: 101 }, (_, index) => [index % 180, index % 90]) },
    { name: 'Too large to monitor', corners: [[0, 0], [11, 0], [11, 11]] },
  ]
  for (const body of invalid) {
    assert.equal((await send('POST', '', body, ana)).status, 400)
  }

  const { id } = (await send('POST', '', { name: 'Port', corners: SHAPE }, ana)).body.zone
  assert.equal((await send('PUT', `/${id}`, { name: 'Invalid', corners: [[24, 60]] }, ana)).status, 400)
  assert.equal((await send('PUT', '/not-an-id', { name: 'Port', corners: SHAPE }, ana)).status, 404)
})
