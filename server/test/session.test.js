import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import jwt from 'jsonwebtoken'
import { startServer, request } from './helpers.js'
import { prisma } from '../src/db.js'

let server
before(async () => { server = await startServer() })
after(() => server.close())

const PASSWORD = 'password123'
const HOUR = 60 * 60 * 1000
const send = (method, path, body, cookie) => request(server.url, method, path, body, cookie)
const me = (cookie) => send('GET', '/api/auth/me', null, cookie)
const login = (email, password = PASSWORD) => send('POST', '/api/auth/login', { email, password })

// Makes an account and returns { id, email, cookie }.
async function signUp(name) {
  const email = `${name}-session@test.local`
  const res = await send('POST', '/api/auth/signup', { name, email, password: PASSWORD })
  return { id: res.body.user.id, email, cookie: res.cookie }
}
const change = (person, data) => prisma.user.update({ where: { id: person.id }, data })

test('logging in tells the browser only who you are', async () => {
  const ana = await signUp('ana')
  const { user } = (await login(ana.email)).body
  assert.deepEqual(user, { id: ana.id, name: 'ana', email: ana.email, role: 'USER' })
  assert.deepEqual((await me(ana.cookie)).body.user, user)
})

test('logins from before session versions existed still work', async () => {
  const ben = await signUp('ben')
  const oldToken = jwt.sign({ userId: ben.id }, process.env.JWT_SECRET, { expiresIn: '7d' })
  assert.equal((await me(`token=${oldToken}`)).body.user?.email, ben.email)
})

test('raising the session version ends every login made before it', async () => {
  const cara = await signUp('cara')
  await change(cara, { sessionVersion: { increment: 1 } })
  assert.equal((await me(cara.cookie)).status, 401)
  assert.equal((await send('GET', '/api/air/watchlist', null, cara.cookie)).status, 401)

  const again = await login(cara.email)
  assert.equal((await me(again.cookie)).status, 200)
})

test('a suspended person is told why their open browser was logged out', async () => {
  const dan = await signUp('dan')
  // An admin suspending someone also raises the version. The suspension is what they should hear about.
  await change(dan, { suspendedAt: new Date(), sessionVersion: { increment: 1 } })
  const res = await me(dan.cookie)
  assert.equal(res.status, 401)
  assert.match(res.body.error, /suspended/)
})

test('at log in, only the right password reveals that an account is suspended', async () => {
  const eve = await signUp('eve')
  await change(eve, { suspendedAt: new Date() })

  const wrong = await login(eve.email, 'not-her-password')
  assert.equal(wrong.status, 401)
  assert.equal(wrong.body.error, 'Wrong email or password')

  const right = await login(eve.email)
  assert.equal(right.status, 403)
  assert.match(right.body.error, /suspended/)
  assert.equal(right.cookie, undefined)
})

test('a temporary password gets you nothing until you choose your own', async () => {
  const flo = await signUp('flo')
  await change(flo, { temporaryPasswordUntil: new Date(Date.now() + HOUR) })

  const { body, cookie } = await login(flo.email)
  assert.equal(body.user.mustChangePassword, true)
  assert.equal((await me(cookie)).body.user.mustChangePassword, true)
  assert.equal((await send('GET', '/api/air/watchlist', null, cookie)).status, 403)
  assert.equal((await send('GET', '/api/admin/users', null, cookie)).status, 403)
  assert.equal((await send('POST', '/api/auth/logout', null, cookie)).status, 204)
})

test('a temporary password stops working when its time is up', async () => {
  const gus = await signUp('gus')
  await change(gus, { temporaryPasswordUntil: new Date(Date.now() - 1000) })

  assert.equal((await login(gus.email, 'not-his-password')).body.error, 'Wrong email or password')
  const res = await login(gus.email)
  assert.equal(res.status, 403)
  assert.match(res.body.error, /expired/)
  assert.equal(res.cookie, undefined)
})

test('the time of the last log in is saved', async () => {
  const hal = await signUp('hal')
  await change(hal, { lastLoginAt: null })
  await login(hal.email, 'not-his-password')
  assert.equal((await prisma.user.findUnique({ where: { id: hal.id } })).lastLoginAt, null)

  await login(hal.email)
  const { lastLoginAt } = await prisma.user.findUnique({ where: { id: hal.id } })
  assert.ok(Date.now() - lastLoginAt.getTime() < 10000)
})
