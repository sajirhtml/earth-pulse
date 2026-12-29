import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { addAccount as add, PASSWORD, request, startServer } from './helpers.js'
import { prisma } from '../src/db.js'

let server
let boss
before(async () => {
  server = await startServer()
  boss = await addAccount('boss', { role: 'ADMIN' })
})
after(() => server.close())

const addAccount = (name, extra) => add(server, name, extra)
const send = (method, path, body, cookie) => request(server.url, method, path, body, cookie)
const asBoss = (method, path, body) => send(method, `/api/admin${path}`, body, boss.cookie)
const list = async (query = '') => (await asBoss('GET', `/users${query}`)).body
const saved = (person) => prisma.user.findUnique({ where: { id: person.id } })
const login = (person, password = PASSWORD) => send('POST', '/api/auth/login', { email: person.email, password })
const me = (person) => send('GET', '/api/auth/me', null, person.cookie)
const messages = async (person) => (await send('GET', '/api/notifications', null, person.cookie)).body.notifications

test('visitors and ordinary users are refused everywhere', async () => {
  const user = await addAccount('user')
  const addresses = [
    ['GET', '/stats'], ['GET', '/users'], ['PATCH', `/users/${boss.id}`], ['DELETE', `/users/${boss.id}`],
    ['POST', `/users/${boss.id}/temporary-password`],
  ]
  for (const [method, path] of addresses) {
    const body = method === 'GET' ? null : { role: 'USER' }
    assert.equal((await send(method, `/api/admin${path}`, body)).status, 401, `${method} ${path}`)
    assert.equal((await send(method, `/api/admin${path}`, body, user.cookie)).status, 403, `${method} ${path}`)
  }
  assert.equal((await saved(boss)).role, 'ADMIN')
})

test('the list shows who has an account and how much they saved, but not what', async () => {
  const ana = await addAccount('ana')
  await send('POST', '/api/air/watchlist', { icao24: 'FFE001', nickname: 'My secret' }, ana.cookie)
  await send('POST', '/api/air/watchlist', { icao24: 'FFE002' }, ana.cookie)
  await send('POST', '/api/water/zones', {
    name: 'Helsinki port',
    corners: [[24, 60], [25, 60], [25, 61]],
  }, ana.cookie)
  await send('POST', '/api/water/watchlist', { mmsi: '123456789', name: 'Test vessel' }, ana.cookie)

  const [row] = (await list('?q=ana@test')).users
  const { createdAt, lastLoginAt, ...details } = row
  assert.ok(Date.parse(createdAt) && Date.parse(lastLoginAt))
  assert.deepEqual(details, {
    id: ana.id, name: 'ana', email: ana.email, role: 'USER', suspended: false, temporaryPassword: false, online: false,
    saved: [
      { what: 'Watched aircraft', count: 2 },
      { what: 'Tracked areas', count: 0 },
      { what: 'Water zones', count: 1 },
      { what: 'Watched vessels', count: 1 },
    ],
  })
  assert.doesNotMatch(JSON.stringify(await list()), /secret|password"|\$2/)
})

test('the list is searched by name or email, filtered, and comes 20 at a time', async () => {
  const data = Array.from({ length: 23 }, (_, i) => ({
    name: `Page ${i}`, email: `page${i}@test.local`, password: 'x', createdAt: new Date(Date.UTC(2030, 0, 1, 0, i)),
  }))
  await prisma.user.createMany({ data })
  const first = await list('?q=page')
  assert.equal(first.users.length, 20)
  assert.equal(first.users[0].name, 'Page 22') // the newest account first
  assert.deepEqual([first.total, first.page, first.pages], [23, 1, 2])
  assert.deepEqual((await list('?q=page&page=2')).users.map((user) => user.name), ['Page 2', 'Page 1', 'Page 0'])
  // A page that no longer exists, because accounts were deleted, shows the last one.
  assert.equal((await list('?q=page&page=9')).page, 2)
  await prisma.user.deleteMany({ where: { name: { startsWith: 'Page ' } } })

  await addAccount('blocked', { suspendedAt: new Date() })
  assert.deepEqual((await list('?show=suspended')).users.map((user) => user.name), ['blocked'])
  assert.deepEqual((await list('?show=admins')).users.map((user) => user.name), ['boss'])
  assert.equal((await list('?show=admins&q=blocked')).total, 0)
  assert.deepEqual(await list('?q=no-such-person'), { users: [], total: 0, page: 1, pages: 1 })
})

test('% and _ in a search are ordinary letters', async () => {
  await prisma.user.createMany({ data: ['a_b', 'axb', '50%', '505'].map((name) => ({ name, email: `${name}-odd@test.local`, password: 'x' })) })
  const names = async (q) => (await list(`?q=${encodeURIComponent(q)}`)).users.map((user) => user.name)
  assert.deepEqual(await names('a_b'), ['a_b'])
  assert.deepEqual(await names('50%'), ['50%'])
  assert.deepEqual(await names('\\'), [])
})

test('an admin can make someone an admin and take it back, and the person is told', async () => {
  const ben = await addAccount('ben')
  assert.equal((await asBoss('PATCH', `/users/${ben.id}`, { role: 'ADMIN' })).status, 204)
  assert.equal((await send('GET', '/api/admin/users', null, ben.cookie)).status, 200) // counts at once
  assert.deepEqual((await messages(ben)).map(({ title, target }) => [title, target]), [['You are now an admin', '/admin']])

  // Once more changes nothing, so there's no second message.
  assert.equal((await asBoss('PATCH', `/users/${ben.id}`, { role: 'ADMIN' })).status, 204)
  assert.equal((await messages(ben)).length, 1)

  assert.equal((await asBoss('PATCH', `/users/${ben.id}`, { role: 'USER' })).status, 204)
  assert.equal((await send('GET', '/api/admin/users', null, ben.cookie)).status, 403)
  assert.equal((await messages(ben))[0].title, 'You are no longer an admin')
})

test('a suspended person is logged out, can not log in, and is told why', async () => {
  const cara = await addAccount('cara')
  assert.equal((await asBoss('PATCH', `/users/${cara.id}`, { suspended: true })).status, 204)
  for (const answer of [await me(cara), await login(cara)]) assert.match(answer.body.error, /suspended/)
  assert.equal((await login(cara, 'wrong')).body.error, 'Wrong email or password')
  assert.equal((await asBoss('PATCH', `/users/${cara.id}`, { role: 'ADMIN' })).status, 409) // an admin who can't log in

  assert.equal((await asBoss('PATCH', `/users/${cara.id}`, { suspended: false })).status, 204)
  assert.equal((await me(cara)).status, 401) // logins from before are over
  assert.equal((await login(cara)).status, 200)
})

test('a temporary password works once it has been given, and has to be replaced', async () => {
  const dan = await addAccount('dan')
  for (let i = 0; i < 6; i += 1) await login(dan, 'forgotten') // now they'd have to wait

  const { status, body } = await asBoss('POST', `/users/${dan.id}/temporary-password`)
  assert.equal(status, 200)
  assert.match(body.password, /^[a-z2-9]{4}-[a-z2-9]{4}-[a-z2-9]{4}$/)
  const hours = (Date.parse(body.until) - Date.now()) / 3600000
  assert.ok(hours > 23.9 && hours <= 24, String(hours))
  assert.equal((await me(dan)).status, 401) // whoever was logged in is out
  assert.equal((await list(`?q=${dan.email}`)).users[0].temporaryPassword, true)

  // The wait was for the old password.
  const again = await login(dan, body.password)
  assert.equal(again.status, 200)
  assert.equal(again.body.user.mustChangePassword, true)
  assert.equal((await send('GET', '/api/air/watchlist', null, again.cookie)).status, 403)
  assert.equal((await send('PUT', '/api/account/password', { newPassword: 'dans-own-one' }, again.cookie)).status, 200)
  assert.equal((await login(dan, 'dans-own-one')).body.user.mustChangePassword, undefined)
})

test('deleting an account removes everything the person saved', async () => {
  const eva = await addAccount('eva')
  await send('POST', '/api/air/watchlist', { icao24: 'FFE003' }, eva.cookie)
  assert.equal((await asBoss('DELETE', `/users/${eva.id}`)).status, 204)
  assert.equal(await saved(eva), null)
  assert.equal(await prisma.airWatchlist.count({ where: { userId: eva.id } }), 0)
  assert.equal((await me(eva)).status, 401)
  assert.equal((await asBoss('DELETE', `/users/${eva.id}`)).status, 404)
})

// Everything an admin can do to an account
const actions = [
  ['PATCH', '', { role: 'ADMIN' }], ['PATCH', '', { role: 'USER' }], ['PATCH', '', { suspended: true }],
  ['PATCH', '', { suspended: false }], ['DELETE', '', null], ['POST', '/temporary-password', null],
]

test('nobody can change their own account here', async () => {
  for (const [method, path, body] of actions) {
    assert.equal((await asBoss(method, `/users/${boss.id}${path}`, body)).status, 409, `${method}${path} ${JSON.stringify(body)}`)
  }
  assert.equal((await me(boss)).status, 200)
})

test('another admin can only lose their admin rights; the rest has to wait until then', async () => {
  const fay = await addAccount('fay', { role: 'ADMIN' })
  for (const [method, path, body] of actions.slice(2)) {
    const answer = await asBoss(method, `/users/${fay.id}${path}`, body)
    assert.equal(answer.status, 409, `${method}${path} ${JSON.stringify(body)}`)
    assert.match(answer.body.error, /admin rights/)
  }
  assert.equal((await me(fay)).status, 200)
  assert.equal((await asBoss('PATCH', `/users/${fay.id}`, { role: 'USER' })).status, 204)
  assert.equal((await asBoss('DELETE', `/users/${fay.id}`)).status, 204)
})

test('requests that make no sense are refused', async () => {
  const gil = await addAccount('gil')
  for (const body of [{}, { role: 'KING' }, { suspended: 'yes' }, { role: 'USER', suspended: true }, { name: 'New name' }]) {
    assert.equal((await asBoss('PATCH', `/users/${gil.id}`, body)).status, 400, JSON.stringify(body))
  }
  for (const id of ['0', '999999999', 'abc', '1e3', '99999999999999999999']) {
    assert.equal((await asBoss('PATCH', `/users/${id}`, { role: 'ADMIN' })).status, 404, id)
  }
})

test('when two admins remove each other at the same moment, exactly one stays', async () => {
  // Several rounds, because without the lock it only goes wrong some of the time.
  for (let round = 0; round < 5; round += 1) {
    const [left, right] = [await addAccount(`left${round}`, { role: 'ADMIN' }), await addAccount(`right${round}`, { role: 'ADMIN' })]
    const remove = (actor, target) => send('PATCH', `/api/admin/users/${target.id}`, { role: 'USER' }, actor.cookie)
    const results = await Promise.all([remove(left, right), remove(right, left)])
    assert.deepEqual(results.map(({ status }) => status).sort(), [204, 403], `round ${round}`)
    const roles = [(await saved(left)).role, (await saved(right)).role].sort()
    assert.deepEqual(roles, ['ADMIN', 'USER'], `round ${round}`)
    await prisma.user.deleteMany({ where: { id: { in: [left.id, right.id] } } })
  }
})

test('the counts at the top', async () => {
  const [users, admins, suspended] = await Promise.all([
    prisma.user.count(), prisma.user.count({ where: { role: 'ADMIN' } }), prisma.user.count({ where: { suspendedAt: { not: null } } }),
  ])
  const { body } = await asBoss('GET', '/stats')
  assert.deepEqual(body, { users, admins, suspended, online: 0, openReports: 0 })
})
