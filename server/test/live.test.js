import { test, before, after, afterEach } from 'node:test'
import assert from 'node:assert/strict'
import { once } from 'node:events'
import { setTimeout as delay } from 'node:timers/promises'
import { io } from 'socket.io-client'
import { startServer, request } from './helpers.js'
import { prisma } from '../src/db.js'
import { onlineUserIds, recheckUser, sendToAdmins, sendToUser } from '../src/shared/live.js'

const HOUR = 60 * 60 * 1000
let server
let ana
let ben
let boss
const open = [] // connections to close after each test

// Makes an account and logs it in. `extra` can set a role or a temporary password.
async function addAccount(name, extra = {}) {
  const email = `${name}-live@test.local`
  const answer = await request(server.url, 'POST', '/api/auth/signup', { name, email, password: 'password123' })
  await prisma.user.update({ where: { id: answer.body.user.id }, data: extra })
  return { id: answer.body.user.id, cookie: answer.cookie }
}

// Opens the live channel as a browser with this cookie would. `heard` lists what arrives.
async function connect(cookie) {
  const socket = io(server.url, {
    path: '/api/socket.io',
    extraHeaders: cookie ? { cookie } : {},
    forceNew: true,
    reconnection: false,
  })
  open.push(socket)
  socket.heard = []
  socket.onAny((event) => socket.heard.push(event))
  await once(socket, 'connect')
  return socket
}

before(async () => {
  server = await startServer()
  ana = await addAccount('ana')
  ben = await addAccount('ben')
  boss = await addAccount('boss', { role: 'ADMIN' })
})
afterEach(() => open.splice(0).forEach((socket) => socket.disconnect()))
after(() => server.close())

test('a message for someone reaches all their devices, and nobody else', async () => {
  const [phone, laptop, other, visitor] = [
    await connect(ana.cookie), await connect(ana.cookie), await connect(ben.cookie), await connect(),
  ]
  sendToUser(ana.id, 'notifications')
  await once(phone, 'notifications')
  await delay(100)
  assert.deepEqual(laptop.heard, ['notifications'])
  assert.deepEqual(other.heard, [])
  assert.deepEqual(visitor.heard, [])
})

test('a message for admins reaches only admins', async () => {
  const [admin, user, visitor] = [await connect(boss.cookie), await connect(ana.cookie), await connect()]
  sendToAdmins('reports')
  await once(admin, 'reports')
  await delay(100)
  assert.deepEqual(user.heard, [])
  assert.deepEqual(visitor.heard, [])
})

test('it knows who is online, once each', async () => {
  await connect(ana.cookie)
  await connect(ana.cookie)
  await connect()
  assert.deepEqual([...onlineUserIds()], [ana.id])
})

test('a login that no longer counts can connect, but as nobody', async () => {
  const gone = await addAccount('gone', { suspendedAt: new Date() })
  const temporary = await addAccount('temporary', { temporaryPasswordUntil: new Date(Date.now() + HOUR) })
  await connect(gone.cookie)
  await connect(temporary.cookie)
  await connect('token=made-up')
  assert.deepEqual([...onlineUserIds()], [])
})

test('if the database cannot say who someone is, the server keeps running and their page tries again', async (t) => {
  t.mock.method(console, 'warn', () => {})
  const { findUnique } = prisma.user
  prisma.user.findUnique = async () => {
    prisma.user.findUnique = findUnique // it's back for the next try
    throw new Error('the database is down')
  }
  const socket = io(server.url, {
    path: '/api/socket.io',
    extraHeaders: { cookie: ana.cookie },
    forceNew: true,
    reconnectionDelay: 50,
  })
  open.push(socket)
  await once(socket, 'connect', { signal: AbortSignal.timeout(3000) })
  assert.deepEqual([...onlineUserIds()], [ana.id])
})

test('checking someone again closes their connections and nobody else’s', async () => {
  const [mine, other] = [await connect(ana.cookie), await connect(ben.cookie)]
  const start = Date.now()
  recheckUser(ana.id)
  const [reason] = await once(mine, 'disconnect')
  assert.equal(reason, 'io server disconnect')
  // The answer with the new cookie has to reach the browser before its connection closes.
  assert.ok(Date.now() - start >= 400, 'not at once')
  assert.equal(other.connected, true)
})

test('changing your password, logging out other devices and deleting your account do that', async () => {
  const eva = await addAccount('eva')
  const send = async (method, path, body) => {
    const socket = await connect(eva.cookie)
    const answer = await request(server.url, method, `/api/account${path}`, body, eva.cookie)
    assert.ok(answer.status < 300, `${path} answered ${answer.status}`)
    if (answer.cookie && answer.status !== 204) eva.cookie = answer.cookie
    await once(socket, 'disconnect', { signal: AbortSignal.timeout(3000) })
    return answer
  }
  await send('PUT', '/password', { currentPassword: 'password123', newPassword: 'password456' })
  eva.cookie = (await send('POST', '/logout-others')).cookie
  await send('POST', '/delete', { password: 'password456' })
})

test('without the channel, sending does nothing', async () => {
  await server.close() // commands such as demo:notify never start it
  sendToUser(ana.id, 'notifications')
  sendToAdmins('reports')
  recheckUser(ana.id)
  assert.deepEqual([...onlineUserIds()], [])
})
