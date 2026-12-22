// Shared by the tests: start the app on a spare port and send requests to it.
import { once } from 'node:events'
import { createServer } from 'node:http'
import bcrypt from 'bcryptjs'
import { app } from '../src/app.js'
import { prisma } from '../src/db.js'
import { startLive, stopLive } from '../src/shared/live.js'

async function removeTestRows() {
  await prisma.user.deleteMany({ where: { email: { endsWith: '@test.local' } } }) // and what they saved
  await prisma.announcement.deleteMany() // these outlive the admin who sent them
}

// The tests add and delete accounts, so they only run on the test database (see run.js).
const onTestDatabase = () => new URL(process.env.DATABASE_URL).pathname.endsWith('_test')

export async function startServer() {
  if (!onTestDatabase()) throw new Error('Run the tests with "npm test", which uses a test database')
  await removeTestRows() // left over if an earlier run was stopped halfway
  const server = createServer(app)
  startLive(server)
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  return {
    url: `http://127.0.0.1:${server.address().port}`,
    async close() {
      stopLive()
      server.closeAllConnections()
      server.close()
      await removeTestRows()
      await prisma.$disconnect()
    },
  }
}

export const PASSWORD = 'password123'

/** Makes an account and logs it in: { id, name, email, cookie }. `extra` can set its role, for example. */
export async function addAccount(server, name, extra = {}) {
  const email = `${name}@test.local`
  const password = await bcrypt.hash(PASSWORD, 4) // a quick hash, so the tests are quick
  const { id } = await prisma.user.create({ data: { name, email, password, ...extra } })
  const { cookie } = await request(server.url, 'POST', '/api/auth/login', { email, password: PASSWORD })
  return { id, name, email, cookie }
}

// Sends one request. Returns the status, the JSON body (or null) and the login cookie, if any.
export async function request(url, method, path, body, cookie) {
  const headers = {}
  if (body) headers['content-type'] = 'application/json'
  if (cookie) headers.cookie = cookie
  const response = await fetch(url + path, { method, headers, body: body ? JSON.stringify(body) : undefined })
  const text = await response.text()
  let json = null
  try {
    json = JSON.parse(text)
  } catch {
    // not a JSON reply
  }
  const setCookie = response.headers.getSetCookie().find((value) => value.startsWith('token='))
  return { status: response.status, body: json, cookie: setCookie?.split(';')[0] }
}
