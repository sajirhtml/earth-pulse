import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { addAccount as add, request, startServer } from './helpers.js'
import { prisma } from '../src/db.js'

let server
let boss
let ana
let ben
before(async () => {
  server = await startServer()
  boss = await addAccount('boss', { role: 'ADMIN' })
  ana = await addAccount('ana')
  ben = await addAccount('ben')
})
after(() => server.close())

const addAccount = (name, extra) => add(server, name, extra)
const send = (method, path, body, cookie) => request(server.url, method, path, body, cookie)
const report = (person, message = 'The map stays black', topic = 'air') =>
  send('POST', '/api/reports', { topic, message }, person.cookie)
const mine = async (person) => (await send('GET', '/api/reports', null, person.cookie)).body.reports
const forAdmins = async (query = '') => (await send('GET', `/api/admin/reports${query}`, null, boss.cookie)).body
const close = (id, answer, admin = boss) => send('POST', `/api/admin/reports/${id}/close`, { answer }, admin.cookie)
const messages = async (person) =>
  (await send('GET', '/api/notifications', null, person.cookie)).body.notifications.map(({ title, body, target }) => ({ title, body, target }))
const forget = () => Promise.all([prisma.report.deleteMany(), prisma.notification.deleteMany()])

test('reports need a login, and reading everyone’s needs an admin', async () => {
  for (const [method, path] of [['GET', '/api/reports'], ['POST', '/api/reports']]) {
    assert.equal((await send(method, path)).status, 401, `${method} ${path}`)
  }
  for (const [method, path] of [['GET', '/api/admin/reports'], ['POST', '/api/admin/reports/1/close']]) {
    assert.equal((await send(method, path)).status, 401, `${method} ${path}`)
    assert.equal((await send(method, path, null, ana.cookie)).status, 403, `${method} ${path}`)
  }
})

test('a report reaches the admins, and only its sender sees it besides them', async () => {
  const res = await report(ana, '  The map stays black  ')
  assert.equal(res.status, 201)
  const { id, createdAt, ...details } = res.body.report
  assert.ok(id && Date.parse(createdAt))
  assert.deepEqual(details, { topic: 'air', message: 'The map stays black', answer: '', closedAt: null })

  assert.deepEqual(await mine(ana), [res.body.report])
  assert.deepEqual(await mine(ben), [])
  assert.deepEqual((await forAdmins()).reports, [
    { ...res.body.report, user: { id: ana.id, name: 'ana', email: ana.email }, closedBy: null },
  ])
  assert.deepEqual(await messages(boss), [{ title: 'New problem report', body: 'ana: The map stays black', target: '/admin/reports' }])
  assert.deepEqual(await messages(ana), [])
  await forget()
})

test('a report needs a topic from the list and a message of up to 1,000 characters', async () => {
  const wrong = [
    {}, { topic: 'air' }, { topic: 'air', message: '   ' }, { topic: 'air', message: 5 }, { topic: 'space', message: 'Hi' },
    { message: 'Hi' }, { topic: 'air', message: 'x'.repeat(1001) },
  ]
  for (const body of wrong) {
    assert.equal((await send('POST', '/api/reports', body, ana.cookie)).status, 400, JSON.stringify(body).slice(0, 60))
  }
  for (const topic of ['air', 'water', 'land', 'account', 'other']) {
    assert.equal((await report(ana, 'x'.repeat(1000), topic)).status, 201, topic)
  }
  await forget()
})

test('someone can have 5 open reports, also when they are sent at the same moment', async () => {
  const results = await Promise.all(Array.from({ length: 9 }, (_, i) => report(ana, `Number ${i}`)))
  assert.deepEqual(results.map(({ status }) => status).sort(), [201, 201, 201, 201, 201, 409, 409, 409, 409])
  assert.match(results.find(({ status }) => status === 409).body.error, /5 open reports/)
  assert.equal((await report(ben)).status, 201) // the limit is for each person

  await close((await mine(ana))[0].id, 'Fixed')
  assert.equal((await report(ana)).status, 201)
  await forget()
})

test('an answer closes the report, and its sender is told', async () => {
  const { id } = (await report(ana)).body.report
  assert.equal((await close(id, '  Reload the page.  ')).status, 204)

  const [answered] = await mine(ana)
  assert.equal(answered.answer, 'Reload the page.')
  assert.ok(Date.parse(answered.closedAt))
  assert.deepEqual(await messages(ana), [{ title: 'Your report was answered', body: 'Reload the page.', target: '/account' }])
  assert.equal((await forAdmins()).total, 0)
  assert.equal((await forAdmins('?show=closed')).reports[0].closedBy, 'boss')
  await forget()
})

test('a report can be closed without an answer', async () => {
  const { id } = (await report(ana)).body.report
  assert.equal((await close(id)).status, 204)
  assert.deepEqual(await messages(ana), [{ title: 'Your report was closed', body: 'The map stays black', target: '/account' }])
  await forget()
})

test('admins are told only the beginning of a long report', async () => {
  const { id } = (await report(ana, `${'x'.repeat(138)}😀 and much more`)).body.report
  assert.equal((await messages(boss))[0].body, `ana: ${'x'.repeat(138)}…`) // not half of the emoji
  await close(id)
  await forget()
})

test('when two admins answer the same report, the first answer stays', async () => {
  const other = await addAccount('other', { role: 'ADMIN' })
  const { id } = (await report(ana)).body.report
  const results = await Promise.all([close(id, 'One'), close(id, 'Two', other)])
  assert.deepEqual(results.map(({ status }) => status).sort(), [204, 409])
  const [{ answer }] = await mine(ana)
  assert.equal((await close(id, 'Three')).status, 409)
  assert.equal((await mine(ana))[0].answer, answer)
  assert.equal((await messages(ana)).length, 1)
  await prisma.user.delete({ where: { id: other.id } })
  await forget()
})

test('an answer has to be text of up to 1,000 characters, for a report that exists', async () => {
  const { id } = (await report(ana)).body.report
  assert.equal((await close(id, 'x'.repeat(1001))).status, 400)
  assert.equal((await close(id, 7)).status, 400)
  for (const wrong of ['0', '999999999', 'abc']) assert.equal((await close(wrong, 'Hi')).status, 404, wrong)
  assert.equal((await forAdmins()).total, 1)
  await forget()
})

test('admins get open reports oldest first, closed ones newest first, 20 at a time', async () => {
  const minute = (i) => new Date(Date.UTC(2026, 0, 1, 0, i))
  await prisma.report.createMany({
    data: Array.from({ length: 22 }, (_, i) => ({ userId: ana.id, topic: 'other', message: `Open ${i}`, createdAt: minute(i) })),
  })
  await prisma.report.createMany({
    data: [1, 2, 3].map((i) => ({ userId: ben.id, topic: 'land', message: `Closed ${i}`, closedAt: minute(i) })),
  })
  const first = await forAdmins()
  assert.deepEqual([first.reports.length, first.total, first.page, first.pages], [20, 22, 1, 2])
  assert.equal(first.reports[0].message, 'Open 0')
  assert.deepEqual((await forAdmins('?page=2')).reports.map(({ message }) => message), ['Open 20', 'Open 21'])
  assert.deepEqual((await forAdmins('?show=closed')).reports.map(({ message }) => message), ['Closed 3', 'Closed 2', 'Closed 1'])
  assert.equal((await send('GET', '/api/admin/stats', null, boss.cookie)).body.openReports, 22)
  await forget()
})

test('an answer stays when the admin who gave it is deleted, and a report goes with its sender', async () => {
  const former = await addAccount('former', { role: 'ADMIN' })
  const { id } = (await report(ana)).body.report
  await close(id, 'Done', former)
  await send('PATCH', `/api/admin/users/${former.id}`, { role: 'USER' }, boss.cookie)
  assert.equal((await send('DELETE', `/api/admin/users/${former.id}`, null, boss.cookie)).status, 204)
  const [closed] = (await forAdmins('?show=closed')).reports
  assert.deepEqual([closed.answer, closed.closedBy], ['Done', null])

  const gone = await addAccount('gone')
  await report(gone)
  await send('DELETE', `/api/admin/users/${gone.id}`, null, boss.cookie)
  assert.equal((await forAdmins()).total, 0)
  await forget()
})
