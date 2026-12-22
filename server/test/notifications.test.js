import { test, before, after, beforeEach } from 'node:test'
import assert from 'node:assert/strict'
import { once } from 'node:events'
import { io } from 'socket.io-client'
import { addAccount, request, startServer } from './helpers.js'
import { prisma } from '../src/db.js'
import { deleteOldNotifications, notify, removeNotifications } from '../src/shared/notifications.js'

const DAY = 24 * 60 * 60 * 1000
let server
let ana
let ben
const send = (method, path, body, cookie) => request(server.url, method, `/api/notifications${path}`, body, cookie)
const listOf = async (person) => (await send('GET', '', undefined, person.cookie)).body.notifications

before(async () => {
  server = await startServer()
  ana = await addAccount(server, 'ana')
  ben = await addAccount(server, 'ben')
})
beforeEach(() => prisma.notification.deleteMany({ where: { userId: { in: [ana.id, ben.id] } } }))
after(() => server.close())

test('everyone in the list is told, and sees only their own', async () => {
  await notify([ana.id, ben.id], { module: 'air', title: 'BG101 is active', body: 'In the air', target: '702BG1' })
  await notify([ben.id], { title: 'Only for Ben' })

  const [note, ...rest] = await listOf(ana)
  assert.equal(rest.length, 0)
  const { id, at, ...details } = note
  assert.ok(Number.isInteger(id))
  assert.ok(Date.now() - Date.parse(at) < 30000)
  assert.deepEqual(details, { module: 'air', title: 'BG101 is active', body: 'In the air', target: '702BG1', read: false })
  assert.equal((await listOf(ben)).length, 2)
})

test('the newest comes first, whatever order the database numbered them in', async () => {
  const at = (days) => new Date(Date.now() - days * DAY)
  await prisma.notification.create({ data: { userId: ana.id, title: 'today', at: at(0) } })
  await prisma.notification.create({ data: { userId: ana.id, title: 'two days ago', at: at(2) } })
  await prisma.notification.create({ data: { userId: ana.id, title: 'yesterday', at: at(1) } })
  assert.deepEqual((await listOf(ana)).map((note) => note.title), ['today', 'yesterday', 'two days ago'])
})

test('their open pages hear about it straight away', async () => {
  const page = io(server.url, { path: '/api/socket.io', extraHeaders: { cookie: ana.cookie }, reconnection: false })
  await once(page, 'connect')
  const heard = once(page, 'notifications', { signal: AbortSignal.timeout(3000) })
  await notify([ana.id], { title: 'Hello' })
  await heard

  // Reading them on one device tells the others too.
  const heardAgain = once(page, 'notifications', { signal: AbortSignal.timeout(3000) })
  await send('POST', '/read', { ids: [(await listOf(ana))[0].id] }, ana.cookie)
  await heardAgain
  page.disconnect()
})

test('an account that no longer exists does not cost the others their message', async (t) => {
  t.mock.method(console, 'warn', () => {})
  await notify([2147483647, ana.id], { title: 'Still arrives' })
  assert.equal((await listOf(ana))[0].title, 'Still arrives')
})

test('a number as the target and a text that is too long arrive too', async () => {
  await notify([ana.id], { module: 'water', title: 'x'.repeat(200), body: 'y'.repeat(2000), target: 230123456 })
  const [note] = await listOf(ana)
  assert.deepEqual([note.title.length, note.body.length, note.target], [120, 1000, '230123456'])
  await assert.doesNotReject(notify([ana.id], { body: 'forgot the title' }))
  await prisma.notification.deleteMany({ where: { userId: ana.id, module: null } })
  await removeNotifications(ana.id, 'water', 230123456)
  assert.deepEqual(await listOf(ana), [])
})

test('a text cut in the middle of an emoji arrives without that emoji', async () => {
  // An emoji counts as two characters, and the database refuses to store half of one.
  await notify([ana.id], { title: `${'x'.repeat(119)}😀`, body: `${'y'.repeat(998)}😀😀` })
  const [note] = await listOf(ana)
  assert.equal(note?.title, 'x'.repeat(119))
  assert.equal(note.body, `${'y'.repeat(998)}😀`)
  await prisma.notification.deleteMany({ where: { id: note.id } })
})

test('you can mark your own read, and nobody else’s', async () => {
  await notify([ana.id], { title: 'One' })
  const [note] = await listOf(ana)
  assert.equal((await send('POST', '/read', { ids: [note.id] }, ben.cookie)).status, 204)
  assert.equal((await listOf(ana))[0].read, false)
  assert.equal((await send('POST', '/read', { ids: [note.id] }, ana.cookie)).status, 204)
  assert.equal((await listOf(ana))[0].read, true)
})

test('they need a login, and a list of numbers to mark', async () => {
  assert.equal((await send('GET', '')).status, 401)
  assert.equal((await send('POST', '/read', { ids: [1] })).status, 401)
  for (const ids of [undefined, 'all', ['1'], [1.5], Array(101).fill(1)]) {
    assert.equal((await send('POST', '/read', { ids }, ana.cookie)).status, 400, JSON.stringify(ids))
  }
})

test('after a week they are deleted', async () => {
  await prisma.notification.create({ data: { userId: ana.id, title: 'old', at: new Date(Date.now() - 8 * DAY) } })
  await prisma.notification.create({ data: { userId: ana.id, title: 'recent', at: new Date(Date.now() - 6 * DAY) } })
  await deleteOldNotifications()
  assert.deepEqual((await listOf(ana)).map((note) => note.title), ['recent'])
})
