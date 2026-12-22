import { test, beforeEach, after } from 'node:test'
import assert from 'node:assert/strict'
import { call, onUnauthorized } from './api.js'

const realFetch = globalThis.fetch
let answer // what the fake server says next
let sent
beforeEach(() => {
  sent = null
  globalThis.fetch = async (url, options) => {
    sent = { url, ...options }
    return answer()
  }
})
after(() => { globalThis.fetch = realFetch })

const json = (status, body) => () => new Response(JSON.stringify(body), { status })
const UNREACHABLE = { message: 'Could not reach the server. Try again.', status: 0 }

test('sends JSON and returns the answer', async () => {
  answer = json(200, { entries: [1] })
  assert.deepEqual(await call('POST', '/api/things', { name: 'x' }), { entries: [1] })
  assert.equal(sent.method, 'POST')
  assert.equal(sent.body, '{"name":"x"}')
  assert.equal(sent.headers['content-type'], 'application/json')
})

test('an empty answer is null', async () => {
  answer = () => new Response(null, { status: 204 })
  assert.equal(await call('DELETE', '/api/things/1'), null)
})

test('a refusal is thrown with the message and the status', async () => {
  answer = json(409, { error: 'That email already has an account' })
  await assert.rejects(call('PUT', '/api/account'), { message: 'That email already has an account', status: 409 })
})

test('no connection, and an error page from something in between, both count as unreachable', async () => {
  answer = () => { throw new TypeError('Failed to fetch') }
  await assert.rejects(call('GET', '/api/things'), UNREACHABLE)
  answer = () => new Response('<h1>Bad gateway</h1>', { status: 502 }) // while Render restarts the server
  await assert.rejects(call('GET', '/api/things'), UNREACHABLE)
})

test('says so when the login has ended, except for the log in addresses themselves', async () => {
  let told = 0
  const stop = onUnauthorized(() => { told += 1 })
  answer = json(401, { error: 'Log in again to continue' })

  await assert.rejects(call('GET', '/api/notifications'), { status: 401 })
  assert.equal(told, 1)
  // A wrong password is a 401 too, and asking who we are again would never end.
  await assert.rejects(call('POST', '/api/auth/login'), { status: 401 })
  await assert.rejects(call('GET', '/api/auth/me'), { status: 401 })
  assert.equal(told, 1)

  stop()
  await assert.rejects(call('GET', '/api/notifications'), { status: 401 })
  assert.equal(told, 1)
})
