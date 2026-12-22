import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import bcrypt from 'bcryptjs'
import { startServer, request } from './helpers.js'
import { prisma } from '../src/db.js'

let server
before(async () => { server = await startServer() })
after(() => server.close())

const PASSWORD = 'password123'
const HOUR = 60 * 60 * 1000
const send = (method, path, body, cookie) => request(server.url, method, path, body, cookie)
const login = async (email, password = PASSWORD) => send('POST', '/api/auth/login', { email, password })
const me = (cookie) => send('GET', '/api/auth/me', null, cookie)
const saved = (person) => prisma.user.findUnique({ where: { id: person.id } })

// Makes an account and logs it in. `extra` can set a role or a temporary password.
async function addAccount(name, extra = {}) {
  const email = `${name}-account@test.local`
  const password = await bcrypt.hash(PASSWORD, 4) // a quick hash, so the tests are quick
  const { id } = await prisma.user.create({ data: { name, email, password, ...extra } })
  return { id, name, email, cookie: (await login(email)).cookie }
}

test('every account address needs a login', async () => {
  const addresses = [
    ['PUT', '/api/account'], ['PUT', '/api/account/password'],
    ['POST', '/api/account/logout-others'], ['POST', '/api/account/delete'],
  ]
  for (const [method, path] of addresses) {
    assert.equal((await send(method, path, {})).status, 401, path)
  }
})

test('a name can be changed without a password', async () => {
  const ana = await addAccount('ana')
  const res = await send('PUT', '/api/account', { name: '  Ana Rahman ', email: ana.email }, ana.cookie)
  assert.equal(res.status, 200)
  assert.deepEqual(res.body.user, { id: ana.id, name: 'Ana Rahman', email: ana.email, role: 'USER' })
  assert.equal((await me(ana.cookie)).body.user.name, 'Ana Rahman')
})

test('an email can only be changed with the current password', async () => {
  const ben = await addAccount('ben')
  const change = (currentPassword) =>
    send('PUT', '/api/account', { name: 'Ben', email: 'New-Ben@Test.Local', currentPassword }, ben.cookie)

  assert.equal((await change(undefined)).status, 403)
  assert.equal((await change('wrong')).status, 403)
  assert.equal((await saved(ben)).email, ben.email)

  assert.equal((await change(PASSWORD)).body.user.email, 'new-ben@test.local')
  assert.equal((await login('new-ben@test.local')).status, 200)
})

test('the same email in capitals is not a change', async () => {
  const cara = await addAccount('cara')
  const res = await send('PUT', '/api/account', { name: 'Cara', email: ` ${cara.email.toUpperCase()} ` }, cara.cookie)
  assert.equal(res.body.user.email, cara.email)
})

test('an email someone else has is refused', async () => {
  const [dan, eve] = [await addAccount('dan'), await addAccount('eve')]
  const body = { name: 'Dan', email: eve.email, currentPassword: PASSWORD }
  assert.equal((await send('PUT', '/api/account', body, dan.cookie)).status, 409)
  assert.equal((await saved(dan)).email, dan.email)
})

test('a profile follows the same rules as sign up, and nothing else can be changed with it', async () => {
  const flo = await addAccount('flo')
  for (const bad of [{ name: ' ' }, { name: 'x'.repeat(101) }, { email: 'nope' }, { email: undefined }]) {
    const res = await send('PUT', '/api/account', { name: 'Flo', email: flo.email, ...bad }, flo.cookie)
    assert.equal(res.status, 400, JSON.stringify(bad))
  }
  await send('PUT', '/api/account', { name: 'Flo', email: flo.email, role: 'ADMIN' }, flo.cookie)
  assert.equal((await saved(flo)).role, 'USER')
})

test('changing the password keeps this browser logged in and ends every other login', async () => {
  const gus = await addAccount('gus')
  const phone = (await login(gus.email)).cookie
  const change = (body) => send('PUT', '/api/account/password', body, gus.cookie)

  assert.equal((await change({ newPassword: 'a-new-password' })).status, 403)
  assert.equal((await change({ currentPassword: 'wrong', newPassword: 'a-new-password' })).status, 403)
  assert.equal((await me(phone)).status, 200)

  const res = await change({ currentPassword: PASSWORD, newPassword: 'a-new-password' })
  assert.equal(res.status, 200)
  assert.equal(res.body.user.email, gus.email)
  assert.equal((await me(res.cookie)).status, 200)
  assert.equal((await me(phone)).status, 401)
  assert.equal((await login(gus.email)).status, 401)
  assert.equal((await login(gus.email, 'a-new-password')).status, 200)
})

test('a new password must be long enough, short enough and new', async () => {
  const hal = await addAccount('hal')
  // bcrypt ignores everything after 72 bytes. A Bangla letter takes 3 of them.
  for (const newPassword of ['1234567', 'x'.repeat(73), 'ক'.repeat(25), PASSWORD, undefined, 12345678]) {
    const res = await send('PUT', '/api/account/password', { currentPassword: PASSWORD, newPassword }, hal.cookie)
    assert.equal(res.status, 400, String(newPassword))
  }
  const longest = await send('PUT', '/api/account/password', { currentPassword: PASSWORD, newPassword: 'x'.repeat(72) }, hal.cookie)
  assert.equal(longest.status, 200)
})

test('someone with a temporary password chooses their own, then can use everything', async () => {
  const ida = await addAccount('ida', { temporaryPasswordUntil: new Date(Date.now() + HOUR) })
  // Nothing else on the account works first.
  assert.equal((await send('PUT', '/api/account', { name: 'Ida', email: ida.email }, ida.cookie)).status, 403)

  // They typed the temporary password a moment ago, so it isn't asked for again.
  const res = await send('PUT', '/api/account/password', { newPassword: 'my-own-password' }, ida.cookie)
  assert.equal(res.status, 200)
  assert.equal(res.body.user.mustChangePassword, undefined)
  assert.equal((await saved(ida)).temporaryPasswordUntil, null)
  assert.equal((await send('GET', '/api/air/watchlist', null, res.cookie)).status, 200)
})

test('other devices can be logged out without changing the password', async () => {
  const jon = await addAccount('jon')
  const phone = (await login(jon.email)).cookie
  const res = await send('POST', '/api/account/logout-others', null, jon.cookie)
  assert.equal(res.status, 204)
  assert.equal((await me(res.cookie)).status, 200)
  assert.equal((await me(phone)).status, 401)
})

test('the current password can not be guessed over and over', async () => {
  const kim = await addAccount('kim')
  const guess = () => send('PUT', '/api/account/password', { currentPassword: 'wrong', newPassword: 'a-new-password' }, kim.cookie)
  for (let i = 0; i < 5; i += 1) assert.equal((await guess()).status, 403)
  assert.equal((await guess()).status, 429)
})

test('deleting an account needs the password, and removes what the person saved', async () => {
  const lea = await addAccount('lea')
  await send('POST', '/api/air/watchlist', { icao24: 'FFE001' }, lea.cookie)
  const remove = (password) => send('POST', '/api/account/delete', { password }, lea.cookie)

  assert.equal((await remove(undefined)).status, 403)
  assert.equal((await remove('wrong')).status, 403)
  assert.ok(await saved(lea))

  const res = await remove(PASSWORD)
  assert.equal(res.status, 204)
  assert.equal(res.cookie, 'token=')
  assert.equal(await saved(lea), null)
  assert.equal(await prisma.airWatchlist.count({ where: { userId: lea.id } }), 0)
  assert.equal((await me(lea.cookie)).status, 401)
})

const removeAccount = (person) => send('POST', '/api/account/delete', { password: PASSWORD }, person.cookie)
const admins = () => prisma.user.count({ where: { role: 'ADMIN' } })

test('the last admin can not delete their account', async () => {
  const boss = await addAccount('boss', { role: 'ADMIN' })
  assert.equal(await admins(), 1)
  const res = await removeAccount(boss)
  assert.equal(res.status, 409)
  assert.match(res.body.error, /only admin/)

  const second = await addAccount('second', { role: 'ADMIN' })
  assert.equal((await removeAccount(boss)).status, 204)
  assert.equal((await removeAccount(second)).status, 409)
  await prisma.user.delete({ where: { id: second.id } })
})

test('when the last two admins leave at the same moment, one stays', async () => {
  // Several rounds, because without the lock it only goes wrong some of the time.
  for (let round = 0; round < 5; round += 1) {
    const pair = [await addAccount(`left${round}`, { role: 'ADMIN' }), await addAccount(`right${round}`, { role: 'ADMIN' })]
    const results = await Promise.all(pair.map(removeAccount))
    assert.deepEqual(results.map(({ status }) => status).sort(), [204, 409], `round ${round}`)
    assert.equal(await admins(), 1)
    await prisma.user.deleteMany({ where: { id: { in: pair.map(({ id }) => id) } } })
  }
})
