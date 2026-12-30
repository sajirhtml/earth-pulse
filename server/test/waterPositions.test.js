import { test, before, after, beforeEach } from 'node:test'
import assert from 'node:assert/strict'
import { startServer, request } from './helpers.js'
import { prisma } from '../src/db.js'
import { deleteExpiredPositions, KEEP_MS } from '../src/features/water/positions.js'

const realFetch = globalThis.fetch
let upstream
let server
let ana
let areaId = 0

globalThis.fetch = (url, options) => {
  if (String(url).startsWith('http://127.0.0.1')) return realFetch(url, options)
  return Promise.resolve(new Response(JSON.stringify(upstream(String(url)))))
}

const sendArea = (bbox) => request(server.url, 'GET', `/api/water/vessels?bbox=${encodeURIComponent(bbox)}`)
const fixture = (properties) => ({
  type: 'Feature',
  geometry: { type: 'Point', coordinates: [24.95, 60.1] },
  properties,
})
const collection = (features) => ({ type: 'FeatureCollection', features })
const nextArea = () => {
  areaId += 1
  return `20.${String(areaId).padStart(3, '0')},50,21.${String(areaId).padStart(3, '0')},51`
}

before(async () => {
  server = await startServer()
  ana = (await request(server.url, 'POST', '/api/auth/signup', {
    name: 'Water history',
    email: 'water-history@test.local',
    password: 'password123',
  })).cookie
})
after(async () => {
  globalThis.fetch = realFetch
  await prisma.waterPosition.deleteMany({ where: { mmsi: { in: ['123456789', '234567890', '345678901', '456789012'] } } })
  return server.close()
})
beforeEach(async () => {
  upstream = () => collection([])
  await prisma.waterPosition.deleteMany({ where: { mmsi: { in: ['123456789', '234567890', '345678901', '456789012'] } } })
})

test('area answers are returned but never save every ship in the viewport', async () => {
  const seen = '2026-12-25T09:00:00.000Z'
  upstream = () => collection([fixture({
    mmsi: '123456789',
    name: 'Cargo One',
    type: 70,
    sog: 12.3,
    cog: 198,
    destination: 'Rotterdam',
    seen,
  }), fixture({ mmsi: '234567890', seen })])
  const bbox = nextArea()

  const first = await sendArea(bbox)
  const cached = await sendArea(bbox)
  assert.equal(first.status, 200)
  assert.equal(cached.status, 200)
  assert.equal(first.body.features.length, 2)
  assert.equal(await prisma.waterPosition.count(), 0)
})

test('only followed-ship details are saved, once per reported position', async () => {
  const seen = '2026-12-25T09:02:00.000Z'
  upstream = (url) => url.endsWith('/vessels/345678901')
    ? fixture({ mmsi: '345678901', name: 'Passenger One', seen, particulars: { destination: 'Oslo' } })
    : collection([fixture({ mmsi: '345678901', name: 'Passenger One', seen })])

  assert.equal((await request(server.url, 'GET', '/api/water/vessels/345678901')).status, 200)
  assert.equal(await prisma.waterPosition.count({ where: { mmsi: '345678901' } }), 0)
  assert.equal((await request(server.url, 'GET', '/api/water/vessels/345678901?record=1')).status, 401)
  assert.equal(
    (await request(server.url, 'GET', '/api/water/vessels/345678901?record=1', undefined, ana)).status,
    200,
  )
  assert.equal(
    (await request(server.url, 'GET', '/api/water/vessels/345678901?record=1', undefined, ana)).status,
    200,
  )

  const rows = await prisma.waterPosition.findMany({ where: { mmsi: '345678901' } })
  assert.equal(rows.length, 1)
  assert.equal(rows[0].destination, 'Oslo')
})

test('a failed history write does not delay or fail the live vessel response', async () => {
  const seen = '2026-12-25T09:03:00.000Z'
  upstream = () => fixture({ mmsi: '123456789', name: 'Cargo One', seen })
  let startSaving
  let failSaving
  const savingStarted = new Promise((resolve) => { startSaving = resolve })
  const pendingWrite = new Promise((resolve, reject) => { failSaving = reject })
  const delegate = prisma.waterPosition
  const originalCreateMany = delegate.createMany
  const originalWarn = console.warn
  let writeCalls = 0
  let warning
  delegate.createMany = () => {
    writeCalls += 1
    startSaving()
    return pendingWrite
  }
  console.warn = (message) => { warning = message }
  try {
    const response = await request(server.url, 'GET', '/api/water/vessels/123456789?record=1', undefined, ana)
    assert.equal(response.status, 200)
    await savingStarted
    failSaving(new Error('database offline'))
    await new Promise((resolve) => setImmediate(resolve))

    assert.equal(writeCalls, 1)
    assert.match(warning, /Could not save a followed vessel position/)
  } finally {
    delegate.createMany = originalCreateMany
    console.warn = originalWarn
  }
})

test('prunes reports older than seven days, retaining recent reports', async () => {
  const now = Date.now()
  await prisma.waterPosition.createMany({
    data: [
      {
        mmsi: '456789012',
        latitude: 60,
        longitude: 24,
        observedAt: new Date(now - KEEP_MS - 1000),
        recordedAt: new Date(now - KEEP_MS - 1000),
      },
      {
        mmsi: '456789012',
        latitude: 60.1,
        longitude: 24.1,
        observedAt: new Date(now - KEEP_MS + 1000),
        recordedAt: new Date(now - KEEP_MS + 1000),
      },
    ],
  })

  await deleteExpiredPositions(now)

  const remaining = await prisma.waterPosition.findMany({ where: { mmsi: '456789012' } })
  assert.equal(remaining.length, 1)
  assert.ok(remaining[0].recordedAt.getTime() >= now - KEEP_MS)
})
