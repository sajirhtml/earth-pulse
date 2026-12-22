import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { startServer, request } from './helpers.js'

let server
before(async () => { server = await startServer() })
after(() => server.close())

const list = (cookie) => request(server.url, 'GET', '/api/admin/users', null, cookie)

test('only an admin can list users', async () => {
  assert.equal((await list()).status, 401)

  const user = await request(server.url, 'POST', '/api/auth/signup',
    { name: 'Bo', email: 'bo@test.local', password: 'password123' })
  assert.equal((await list(user.cookie)).status, 403)

  execFileSync(process.execPath, ['prisma/seed.js'], {
    env: { ...process.env, ADMIN_EMAIL: 'boss@test.local', ADMIN_PASSWORD: 'boss-password' },
  })
  const admin = await request(server.url, 'POST', '/api/auth/login',
    { email: 'boss@test.local', password: 'boss-password' })
  const res = await list(admin.cookie)
  assert.equal(res.status, 200)
  assert.ok(res.body.users.some((u) => u.email === 'bo@test.local'))
  assert.ok(res.body.users.every((u) => u.password === undefined))
})
