import { test, after } from 'node:test'
import assert from 'node:assert/strict'
import { prisma } from '../src/db.js'
import { startServer } from './helpers.js'

after(async () => {
  await prisma.user.deleteMany({ where: { email: 'smoke@test.local' } })
  await prisma.$disconnect()
})

test('the tests have a database of their own', async () => {
  const [{ name }] = await prisma.$queryRaw`SELECT DATABASE() AS name`
  assert.match(name, /_test$/)
})

test('the test server refuses to start on any other database', async () => {
  const testUrl = process.env.DATABASE_URL
  process.env.DATABASE_URL = 'mysql://root@localhost:3306/earth_pulse'
  try {
    await assert.rejects(startServer(), /npm test/)
  } finally {
    process.env.DATABASE_URL = testUrl
  }
})

test('a user can be saved and read back', async () => {
  await prisma.user.create({ data: { name: 'Smoke', email: 'smoke@test.local', password: 'x' } })
  const found = await prisma.user.findUnique({ where: { email: 'smoke@test.local' } })
  assert.equal(found.name, 'Smoke')
  assert.equal(found.role, 'USER')
})
