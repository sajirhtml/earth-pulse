import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { addAccount as add, request, startServer } from './helpers.js'
import { prisma } from '../src/db.js'
import { notify } from '../src/shared/notifications.js'

let server
let boss
let ana
before(async () => {
  server = await startServer()
  boss = await addAccount('boss', { role: 'ADMIN' })
  ana = await addAccount('ana')
})
after(() => server.close())

const addAccount = (name, extra) => add(server, name, extra)
const send = (method, path, body, cookie) => request(server.url, method, path, body, cookie)
const announce = (body, admin = boss) => send('POST', '/api/admin/announcements', body, admin.cookie)
const remove = (id) => send('DELETE', `/api/admin/announcements/${id}`, null, boss.cookie)
const list = async () => (await send('GET', '/api/admin/announcements', null, boss.cookie)).body.announcements
const messages = async (person) => (await send('GET', '/api/notifications', null, person.cookie)).body.notifications

test('only admins can read, send and delete announcements', async () => {
  for (const [method, path] of [['GET', ''], ['POST', ''], ['DELETE', '/1']]) {
    const body = method === 'POST' ? { title: 'Hi' } : null
    assert.equal((await send(method, `/api/admin/announcements${path}`, body)).status, 401, method)
    assert.equal((await send(method, `/api/admin/announcements${path}`, body, ana.cookie)).status, 403, method)
  }
  assert.deepEqual(await list(), [])
})

test('an announcement reaches everyone who is not suspended, and deleting it takes it back', async () => {
  const blocked = await addAccount('blocked')
  await prisma.user.update({ where: { id: blocked.id }, data: { suspendedAt: new Date() } })
  await notify([ana.id], { title: 'Something else' })

  const res = await announce({ title: '  Demo on Sunday ', body: ' At 10:00. ' })
  assert.equal(res.status, 201)
  assert.equal(res.body.sentTo, await prisma.user.count({ where: { suspendedAt: null } }))

  for (const person of [ana, boss]) {
    const [{ title, body, module, target, read, at }] = await messages(person)
    assert.deepEqual({ title, body, module, target, read }, { title: 'Demo on Sunday', body: 'At 10:00.', module: null, target: null, read: false })
    assert.ok(Math.abs(Date.parse(at) - Date.now()) < 60000, `sent at ${at}`) // not hours off, in the database's own time
  }
  assert.equal(await prisma.notification.count({ where: { userId: blocked.id } }), 0)

  assert.equal((await remove(res.body.announcement.id)).status, 204)
  assert.deepEqual((await messages(ana)).map(({ title }) => title), ['Something else'])
  assert.deepEqual(await messages(boss), [])
  assert.equal((await remove(res.body.announcement.id)).status, 404)
})

test('an announcement needs a title of up to 120 characters and a text of up to 1,000', async () => {
  const wrong = [
    {}, { title: '  ' }, { title: 5 }, { title: 'x'.repeat(121) }, { title: 'Hi', body: 5 }, { title: 'Hi', body: 'x'.repeat(1001) },
  ]
  for (const body of wrong) assert.equal((await announce(body)).status, 400, JSON.stringify(body).slice(0, 60))
  assert.equal((await announce({ title: 'x'.repeat(120), body: 'x'.repeat(1000) })).status, 201)
  assert.equal((await announce({ title: 'Only a title' })).status, 201)
})

test('the list says who sent it, newest first, also when that admin is gone', async () => {
  const former = await addAccount('former', { role: 'ADMIN' })
  await announce({ title: 'From the former admin' }, former)
  assert.deepEqual((await list()).map(({ title, sentBy }) => [title.slice(0, 21), sentBy]), [
    ['From the former admin', 'former'], ['Only a title', 'boss'], ['x'.repeat(21), 'boss'],
  ])
  await send('PATCH', `/api/admin/users/${former.id}`, { role: 'USER' }, boss.cookie)
  assert.equal((await send('DELETE', `/api/admin/users/${former.id}`, null, boss.cookie)).status, 204)
  const [newest] = await list()
  assert.deepEqual([newest.title, newest.body, newest.sentBy], ['From the former admin', '', null])
})
