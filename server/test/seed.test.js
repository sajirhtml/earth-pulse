import { test, before, after, beforeEach } from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { startServer, request } from './helpers.js'
import { prisma } from '../src/db.js'

let server
before(async () => { server = await startServer() })
after(() => server.close())
beforeEach(() => prisma.user.deleteMany()) // the test database has nobody else in it

const EMAIL = 'Boss@test.local'
const PASSWORD = 'password-from-env'
const send = (method, path, body, cookie) => request(server.url, method, path, body, cookie)
const login = (password, email = EMAIL) => send('POST', '/api/auth/login', { email, password })
const me = (cookie) => send('GET', '/api/auth/me', null, cookie)

// What a deployment runs. `extra` can be ['--reset'], and `env` more settings.
const seed = (extra = [], env = {}) =>
  execFileSync(process.execPath, ['prisma/seed.js', ...extra], {
    env: { ...process.env, ADMIN_EMAIL: EMAIL, ADMIN_PASSWORD: PASSWORD, ...env },
    encoding: 'utf8',
  })

test('makes the first admin from the settings', async () => {
  seed()
  assert.equal((await login(PASSWORD)).body.user.role, 'ADMIN')
})

test('does nothing without the settings', async () => {
  seed([], { ADMIN_EMAIL: '', ADMIN_PASSWORD: '' })
  assert.equal(await prisma.user.count(), 0)
})

test('the next deployment keeps a password the admin has changed', async () => {
  seed()
  const { cookie } = await login(PASSWORD)
  await send('PUT', '/api/account/password', { currentPassword: PASSWORD, newPassword: 'chosen-by-the-admin' }, cookie)

  seed()
  assert.equal((await login('chosen-by-the-admin')).status, 200)
  assert.equal((await login(PASSWORD)).status, 401)
})

test('the next deployment makes no second admin if the first one changed their email', async () => {
  seed()
  const { cookie } = await login(PASSWORD)
  await send('PUT', '/api/account', { name: 'Boss', email: 'new-boss@test.local', currentPassword: PASSWORD }, cookie)

  seed()
  assert.deepEqual(await prisma.user.findMany({ select: { email: true } }), [{ email: 'new-boss@test.local' }])
})

test('an account someone else made with the admin email is taken over, and they are logged out', async () => {
  const squatter = await send('POST', '/api/auth/signup', { name: 'Squatter', email: EMAIL, password: 'squatter-password' })
  assert.equal((await me(squatter.cookie)).status, 200)

  seed()
  assert.equal((await me(squatter.cookie)).status, 401)
  assert.equal((await login('squatter-password')).status, 401)
  assert.equal((await login(PASSWORD)).body.user.role, 'ADMIN')
})

for (const [how, extra, env] of [
  ['npm run admin:reset', ['--reset'], {}],
  ['ADMIN_RESET=true', [], { ADMIN_RESET: 'true' }],
]) {
  test(`${how} lets in an admin who lost their password`, async () => {
    seed()
    const { cookie } = await login(PASSWORD)
    await send('PUT', '/api/account/password', { currentPassword: PASSWORD, newPassword: 'forgotten-since' }, cookie)
    const elsewhere = (await login('forgotten-since')).cookie

    seed(extra, env)
    assert.equal((await login(PASSWORD)).status, 200)
    assert.equal((await me(elsewhere)).status, 401)
  })
}
