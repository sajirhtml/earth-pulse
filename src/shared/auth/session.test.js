import { test, after } from 'node:test'
import assert from 'node:assert/strict'
import { afterAnswer, sessionFor, UNKNOWN } from './session.js'
import { fetchMe } from './authApi.js'

const ANA = { id: 1, name: 'Ana', email: 'ana@x.com', role: 'USER' }
const loggedIn = sessionFor(ANA)
const now = { asked: 3, turn: 3 } // nobody logged in or out since we asked

test('someone logged in, and someone logged out', () => {
  assert.equal(sessionFor(ANA).user, ANA)
  assert.equal(sessionFor(ANA).ready, true)
  assert.equal(sessionFor(null).user, null)
  assert.equal(sessionFor(null).ready, true)
})

test('with a temporary password you are not logged in yet, only pending', () => {
  const session = sessionFor({ ...ANA, mustChangePassword: true })
  assert.equal(session.user, null)
  assert.equal(session.pending.email, 'ana@x.com')
  assert.equal(sessionFor(ANA).pending, null)
})

test('the server saying no logs you out', () => {
  assert.equal(afterAnswer(loggedIn, { loggedOut: true }, now).user, null)
})

test('the server saying who you are updates you, for example after a promotion', () => {
  const admin = { ...ANA, role: 'ADMIN' }
  assert.equal(afterAnswer(loggedIn, { account: admin }, now).user, admin)
})

test('a server that can not be reached does not log you out', () => {
  assert.equal(afterAnswer(loggedIn, { unknown: true }, now), loggedIn)
})

test('at the first visit, a server that can not be reached leaves it open who you are', () => {
  const session = afterAnswer(UNKNOWN, { unknown: true }, now)
  assert.equal(session.ready, false)
  assert.equal(session.failed, true)
  assert.equal(afterAnswer(session, { account: ANA }, now).failed, false)
})

test('an answer from before the last log in or log out is ignored', () => {
  const late = { asked: 2, turn: 3 }
  const loggedOut = sessionFor(null)
  assert.equal(afterAnswer(loggedOut, { account: ANA }, late), loggedOut)
  assert.equal(afterAnswer(loggedIn, { loggedOut: true }, late), loggedIn)
})

const realFetch = globalThis.fetch
after(() => { globalThis.fetch = realFetch })
const serverSays = (make) => { globalThis.fetch = async () => make() }

test('asking the server who we are tells "logged out" from "no answer"', async () => {
  serverSays(() => new Response(JSON.stringify({ user: ANA })))
  assert.deepEqual(await fetchMe(), { account: ANA })

  serverSays(() => new Response(JSON.stringify({ error: 'This account is suspended.' }), { status: 401 }))
  assert.deepEqual(await fetchMe(), { loggedOut: true, reason: 'This account is suspended.' })

  serverSays(() => new Response(JSON.stringify({ error: 'Something went wrong' }), { status: 500 }))
  assert.deepEqual(await fetchMe(), { unknown: true })

  serverSays(() => { throw new TypeError('Failed to fetch') })
  assert.deepEqual(await fetchMe(), { unknown: true })
})
