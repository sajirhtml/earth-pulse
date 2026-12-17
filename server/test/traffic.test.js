import { test, before, after, beforeEach } from 'node:test'
import assert from 'node:assert/strict'
import { startServer, request } from './helpers.js'
import { prisma } from '../src/db.js'
import { sampleTraffic } from '../src/features/air/sampler.js'

const realFetch = globalThis.fetch
let calls // "lat,lon,radius" of each request to the first feed
let skies // what the fake feed has in each circle; a circle not listed here fails
// Requests to our own server go through; requests to the aircraft feeds are faked.
// Failing unknown circles keeps made-up counts out of any real areas in the database.
globalThis.fetch = (url, options) => {
  if (String(url).startsWith('http://127.0.0.1')) return realFetch(url, options)
  const match = String(url).match(/(?:lat|point)\/(-?[\d.]+)\/(?:lon\/)?(-?[\d.]+)\/(?:dist\/)?(\d+)/)
  const circle = match.slice(1).join(',')
  if (String(url).includes('adsb.fi')) calls.push(circle)
  if (!skies[circle]) return Promise.resolve(new Response('', { status: 500 }))
  return Promise.resolve(new Response(JSON.stringify({ ac: skies[circle] })))
}

let server
let ana
let ben
const send = (method, path, body, cookie) => request(server.url, method, `/api/air/regions${path}`, body, cookie)
const signUp = async (email) =>
  (await request(server.url, 'POST', '/api/auth/signup', { name: 'Test', email, password: 'password123' })).cookie
const clean = () => prisma.airRegion.deleteMany({ where: { user: { is: { email: { endsWith: '@test.local' } } } } })
// Counting asks for each area's aircraft, and those answers are saved as snapshots
// (snapshots.js). Remove the fake ones, so they never stand in for real aircraft.
const startedAt = new Date()
const removeTestSnapshots = () => prisma.airSnapshot.deleteMany({ where: { fetchedAt: { gte: startedAt } } })

before(async () => {
  server = await startServer()
  ana = await signUp('ana-traffic@test.local')
  ben = await signUp('ben-traffic@test.local')
})
after(async () => {
  globalThis.fetch = realFetch
  await clean()
  await removeTestSnapshots()
  await server.close()
})
beforeEach(async () => {
  calls = []
  skies = {}
  await clean()
})

// Middle-of-the-ocean spots. Each test uses its own, because the server reuses
// a feed answer for a circle for a few seconds.
const save = async (lat, lon, cookie = ana, name = 'Somewhere') =>
  (await send('POST', '', { name, lat, lon, radius: 30 }, cookie)).body.region
const circleOf = (region) => `${region.latitude},${region.longitude},${region.radius}`
const samples = (region) => prisma.airTrafficSample.findMany({ where: { regionId: region.id }, orderBy: { at: 'asc' } })
const minutesAgo = (minutes) => new Date(Math.floor(Date.now() / 1000) * 1000 - minutes * 60000)
const plane = (feet) => ({ hex: 'fffa01', lat: 1, lon: 1, alt_geom: feet })

test('saving an area rounds it to the circle the server will count', async () => {
  const res = await send('POST', '', { name: '  Dhaka  ', lat: 23.81, lon: 90.41, radius: 30 }, ana)
  assert.equal(res.status, 201)
  const { id, ...region } = res.body.region
  assert.ok(Number.isInteger(id))
  assert.deepEqual(region, { name: 'Dhaka', latitude: 24, longitude: 90.5, radius: 75 })
  const list = await send('GET', '', undefined, ana)
  assert.deepEqual(list.body.regions, [res.body.region])
})

test('an area needs a short name and a real place', async () => {
  const good = { name: 'Dhaka', lat: 23.8, lon: 90.4, radius: 30 }
  for (const bad of [{ name: '  ' }, { name: 'x'.repeat(41) }, { name: 7 }, { lat: 91 }, { lon: 'east' }, { radius: 0 }]) {
    assert.equal((await send('POST', '', { ...good, ...bad }, ana)).status, 400, JSON.stringify(bad))
  }
})

test('each person can save five areas', async () => {
  for (let i = 0; i < 5; i += 1) await save(-40, -100 + i)
  const sixth = await send('POST', '', { name: 'Sixth', lat: -40, lon: -90, radius: 30 }, ana)
  assert.equal(sixth.status, 400)
  assert.match(sixth.body.error, /5/)
  assert.ok(await save(-40, -90, ben), 'someone else still has room')
})

test('areas need a login, and are only visible to their owner', async () => {
  const region = await save(-41, -100)
  assert.equal((await send('GET', '')).status, 401)
  assert.deepEqual((await send('GET', '', undefined, ben)).body.regions, [])
  assert.equal((await send('GET', `/${region.id}/traffic`, undefined, ben)).status, 404)
  assert.equal((await send('DELETE', `/${region.id}`, undefined, ben)).status, 404)
  assert.equal((await send('DELETE', '/abc', undefined, ana)).status, 404)
  assert.equal((await send('DELETE', `/${region.id}`, undefined, ana)).status, 204)
})

test('counts the planes in the air, by how high they are', async () => {
  const region = await save(-42, -100)
  skies[circleOf(region)] = [
    plane(1000), plane(9800), // under 3 km
    plane(9900), plane(29000), // 3 to 9 km
    plane(30000), plane(35000), plane(41000), // over 9 km
    { hex: 'fffa02', lat: 1, lon: 1, alt_baro: 'ground' }, // parked: not counted
    { hex: 'fffa03', alt_geom: 30000 }, // no position: not counted
  ]
  await sampleTraffic()
  const [row] = await samples(region)
  assert.deepEqual([row.low, row.mid, row.high], [2, 2, 3])
})

test('an area two people saved is asked about once, and both get the count', async () => {
  const mine = await save(-43, -100)
  const theirs = await save(-43, -100, ben)
  skies[circleOf(mine)] = [plane(35000)]
  await sampleTraffic()
  assert.equal(calls.filter((circle) => circle === circleOf(mine)).length, 1)
  assert.equal((await samples(mine))[0].high, 1)
  assert.equal((await samples(theirs))[0].high, 1)
})

test('an area is counted every five minutes, not every time', async () => {
  const region = await save(-44, -100)
  skies[circleOf(region)] = []
  await sampleTraffic()
  await sampleTraffic()
  assert.equal((await samples(region)).length, 1)
  await prisma.airTrafficSample.updateMany({ where: { regionId: region.id }, data: { at: minutesAgo(5) } })
  await sampleTraffic()
  assert.equal((await samples(region)).length, 2)
})

test('when the feeds fail, nothing is stored and other areas are still counted', async () => {
  const broken = await save(-45, -100)
  const working = await save(-45, -90)
  skies[circleOf(working)] = [plane(35000)]
  await sampleTraffic()
  assert.equal((await samples(broken)).length, 0) // a zero would claim the sky was empty
  assert.equal((await samples(working)).length, 1)
})

test('counts older than seven days are deleted', async () => {
  const region = await save(-46, -100)
  await prisma.airTrafficSample.createMany({
    data: [8, 6].map((days) => ({ regionId: region.id, at: minutesAgo(days * 24 * 60), low: 1, mid: 1, high: 1 })),
  })
  await sampleTraffic()
  assert.equal((await samples(region)).length, 1)
})

test('traffic lists the counts for your area, oldest first', async () => {
  const region = await save(-47, -100)
  const times = [minutesAgo(5), minutesAgo(15), minutesAgo(10)]
  await prisma.airTrafficSample.createMany({
    data: times.map((at, i) => ({ regionId: region.id, at, low: i, mid: 2, high: 3 })),
  })
  const res = await send('GET', `/${region.id}/traffic`, undefined, ana)
  assert.equal(res.status, 200)
  assert.deepEqual(res.body.samples.map((sample) => sample.low), [1, 2, 0])
  assert.deepEqual(res.body.samples[2], { at: times[0].toISOString(), low: 0, mid: 2, high: 3 })
})
