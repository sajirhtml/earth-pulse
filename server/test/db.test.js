import { test, after } from 'node:test'
import assert from 'node:assert/strict'
import { prisma } from '../src/db.js'

after(async () => {
  await prisma.user.deleteMany({ where: { email: 'smoke@test.local' } })
  await prisma.$disconnect()
})

test('a user can be saved and read back', async () => {
  await prisma.user.create({ data: { name: 'Smoke', email: 'smoke@test.local', password: 'x' } })
  const found = await prisma.user.findUnique({ where: { email: 'smoke@test.local' } })
  assert.equal(found.name, 'Smoke')
  assert.equal(found.role, 'USER')
})
