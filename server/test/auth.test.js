import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import jwt from 'jsonwebtoken'
import { startServer, request } from './helpers.js'

let server
before(async () => { server = await startServer() })
after(() => server.close())

const ana = { name: 'Ana', email: 'ana@test.local', password: 'password123' }
const post = (path, body, cookie) => request(server.url, 'POST', path, body, cookie)
const me = (cookie) => request(server.url, 'GET', '/api/auth/me', null, cookie)

test('sign up creates a User and logs them in', async () => {
  const res = await post('/api/auth/signup', ana)
  assert.equal(res.status, 201)
  assert.equal(res.body.user.role, 'USER')
  assert.equal(res.body.user.password, undefined)
  assert.equal((await me(res.cookie)).body.user.email, 'ana@test.local')
})

test('the same email in capitals or with spaces is refused', async () => {
  const res = await post('/api/auth/signup', { ...ana, email: '  ANA@Test.Local ' })
  assert.equal(res.status, 409)
})

test('bad input gets 400', async () => {
  const bads = [
    { password: '1234567' }, { name: '  ' }, { email: 'nope' }, { email: 123 },
    { name: 'x'.repeat(192) }, // longer than the database column
    { password: 'x'.repeat(73) }, // bcrypt would ignore the end of it
  ]
  for (const bad of bads) {
    const res = await post('/api/auth/signup', { ...ana, email: 'bad@test.local', ...bad })
    assert.equal(res.status, 400, JSON.stringify(bad))
    assert.ok(res.body.error)
  }
})

test('a body that is not valid JSON gets a JSON 400', async () => {
  const res = await fetch(`${server.url}/api/auth/login`, {
    method: 'POST', headers: { 'content-type': 'application/json' }, body: '{oops',
  })
  assert.equal(res.status, 400)
  assert.ok((await res.json()).error)
})

test('nobody can sign up as an admin', async () => {
  const res = await post('/api/auth/signup', { ...ana, email: 'sneaky@test.local', role: 'ADMIN' })
  assert.equal(res.body.user.role, 'USER')
})

test('log in checks the password', async () => {
  assert.equal((await post('/api/auth/login', { email: 'ANA@test.local', password: 'password123' })).status, 200)
  const wrong = await post('/api/auth/login', { email: ana.email, password: 'wrong-password' })
  const unknown = await post('/api/auth/login', { email: 'who@test.local', password: 'password123' })
  assert.equal(wrong.status, 401)
  assert.equal(unknown.status, 401)
  assert.equal(wrong.body.error, unknown.body.error) // don't reveal which emails exist
})

test('log out clears the cookie', async () => {
  const { cookie } = await post('/api/auth/login', ana)
  const out = await post('/api/auth/logout', null, cookie)
  assert.equal(out.status, 204)
  assert.equal(out.cookie, 'token=')
})

test('missing, tampered and expired cookies get 401', async () => {
  const expired = jwt.sign({ userId: 1 }, process.env.JWT_SECRET, { expiresIn: -10 })
  for (const cookie of [undefined, 'token=abc.def.ghi', `token=${expired}`]) {
    assert.equal((await me(cookie)).status, 401)
  }
})

test('the server will not start without JWT_SECRET', () => {
  const run = spawnSync(process.execPath, ['src/index.js'], {
    env: { ...process.env, JWT_SECRET: '' }, encoding: 'utf8', timeout: 10000,
  })
  assert.equal(run.status, 1)
  assert.match(run.stderr, /JWT_SECRET/)
})
