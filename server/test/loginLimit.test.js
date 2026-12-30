import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import bcrypt from 'bcryptjs'
import { startServer } from './helpers.js'
import { prisma } from '../src/db.js'

let server
before(async () => { server = await startServer() })
after(() => server.close())

const PASSWORD = 'password123'

// Saved straight to the database with a quick hash, so 50 wrong passwords don't take 10 seconds.
async function addAccount(name) {
  const email = `${name}-limit@test.local`
  await prisma.user.create({ data: { name, email, password: await bcrypt.hash(PASSWORD, 4) } })
  return email
}

// `address` is where the request seems to come from: the server trusts the proxies in front of it.
async function login(email, password, address) {
  const response = await fetch(`${server.url}/api/auth/login`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-forwarded-for': address },
    body: JSON.stringify({ email, password }),
  })
  const { error } = await response.json()
  return { status: response.status, error, retryAfter: response.headers.get('retry-after') }
}

async function times(count, action) {
  const results = []
  for (let i = 0; i < count; i += 1) results.push(await action(i))
  return results
}
const statuses = (results) => results.map((result) => result.status)

test('after 5 wrong passwords even the right one has to wait', async () => {
  const email = await addAccount('ana')
  const wrong = await times(5, () => login(email, 'wrong', '10.0.0.1'))
  assert.deepEqual(statuses(wrong), [401, 401, 401, 401, 401])

  const sixth = await login(email, PASSWORD, '10.0.0.1')
  assert.equal(sixth.status, 429)
  assert.match(sixth.error, /Wait 15 minutes/)
  assert.ok(sixth.retryAfter > 890 && sixth.retryAfter <= 900, sixth.retryAfter)
})

test('an email with no account gets exactly the same answers', async () => {
  const known = await addAccount('ben')
  const real = await times(6, () => login(known, 'wrong', '10.0.0.2'))
  const unknown = await times(6, () => login('nobody-limit@test.local', 'wrong', '10.0.0.2'))
  const seen = (results) => results.map(({ status, error }) => ({ status, error }))
  assert.deepEqual(seen(unknown), seen(real))
})

test('an email with no account does not answer faster', async () => {
  const email = 'cara-limit@test.local'
  await prisma.user.create({ data: { name: 'Cara', email, password: await bcrypt.hash(PASSWORD, 10) } })
  const time = async (address) => {
    const start = performance.now()
    await login(address, 'wrong', '10.0.0.3')
    return performance.now() - start
  }
  const known = await time(email)
  const unknown = await time('no-one-limit@test.local')
  assert.ok(unknown > known / 3, `known ${known} ms, unknown ${unknown} ms`)
})

test('the right password gives you your tries back', async () => {
  const email = await addAccount('dan')
  for (let round = 0; round < 2; round += 1) {
    await times(4, () => login(email, 'wrong', '10.0.0.4'))
    assert.equal((await login(email, PASSWORD, '10.0.0.4')).status, 200)
  }
})

test('one person guessing does not stop someone else at the same address', async () => {
  const [guessed, other] = [await addAccount('eve'), await addAccount('flo')]
  await times(6, () => login(guessed, 'wrong', '10.0.0.5'))
  assert.equal((await login(other, PASSWORD, '10.0.0.5')).status, 200)
})

test('another spelling of the email gets no extra tries', async () => {
  const email = await addAccount('gus')
  const accented = email.replace('gus', 'gús') // the database says this is the same email
  await times(3, () => login(email, 'wrong', '10.0.0.6'))
  await times(2, () => login(accented, 'wrong', '10.0.0.6'))
  assert.equal((await login(email, PASSWORD, '10.0.0.6')).status, 429)
  assert.equal((await login(accented, PASSWORD, '10.0.0.6')).status, 429)
})

test('someone guessing over and over can not lock the owner out elsewhere', async () => {
  const email = await addAccount('hal')
  const results = await times(60, () => login(email, 'wrong', '10.0.0.7'))
  assert.equal(statuses(results).filter((status) => status === 401).length, 5)
  assert.equal((await login(email, PASSWORD, '10.0.0.8')).status, 200)
})

test('guesses spread over many addresses stop at 50', async () => {
  const email = await addAccount('ida')
  const results = await times(50, (i) => login(email, 'wrong', `10.0.1.${i}`))
  assert.ok(results.every(({ status }) => status === 401))
  assert.equal((await login(email, PASSWORD, '10.0.2.1')).status, 429)
})

test('guesses sent at the same moment are all counted', async () => {
  const email = await addAccount('jon')
  const results = await Promise.all(Array.from({ length: 10 }, () => login(email, 'wrong', '10.0.0.9')))
  assert.deepEqual(statuses(results).sort(), [401, 401, 401, 401, 401, 429, 429, 429, 429, 429])
})

// What Render sends: whatever the visitor put there, their real address, Cloudflare's, one of Render's own.
test('behind Render the visitor\'s own address is counted, not a proxy\'s or a made-up one', async () => {
  const email = await addAccount('kim')
  const from = (visitor, i) => `203.0.113.${i}, ${visitor}, 172.70.0.${i}, 10.1.0.${i}`
  const wrong = await times(6, (i) => login(email, 'wrong', from('198.51.100.1', i)))
  assert.deepEqual(statuses(wrong), [401, 401, 401, 401, 401, 429])
  assert.equal((await login(email, PASSWORD, from('198.51.100.2', 1))).status, 200)
})

test('an email longer than any account can have is refused before it is counted', async () => {
  const res = await login(`${'x'.repeat(200)}@test.local`, 'wrong', '10.0.0.10')
  assert.equal(res.status, 400)
})
