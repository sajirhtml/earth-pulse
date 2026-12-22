import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { startServer, request } from './helpers.js'
import { createDemoNotification } from '../src/features/air/demoNotification.js'

const EMAIL = 'demo-command@test.local'
let server
let cookie
const send = (method, path, body) => request(server.url, method, `/api/air${path}`, body, cookie)

before(async () => {
  server = await startServer()
  const signup = { name: 'Test', email: EMAIL, password: 'password123' }
  cookie = (await request(server.url, 'POST', '/api/auth/signup', signup)).cookie
})
after(() => server.close())

test('the demo command notifies about the aircraft you saved last', async () => {
  await send('POST', '/watchlist', { icao24: 'FFC001', nickname: 'Saved first' })
  await send('POST', '/watchlist', { icao24: 'FFC002', nickname: 'Saved last' })

  assert.deepEqual(await createDemoNotification(EMAIL), { aircraft: 'Saved last', owner: EMAIL })

  const { notifications } = (await request(server.url, 'GET', '/api/notifications', undefined, cookie)).body
  assert.equal(notifications.length, 1)
  assert.equal(notifications[0].title, 'Saved last is active')
  assert.equal(notifications[0].target, 'FFC002')
  assert.equal(notifications[0].read, false)
  assert.ok(Date.now() - Date.parse(notifications[0].at) < 30000, 'recent enough to pop up')
})

test('with nothing saved, it makes nothing', async () => {
  assert.equal(await createDemoNotification('nobody@test.local'), null)
})
