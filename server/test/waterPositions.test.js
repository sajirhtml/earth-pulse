import { test, before, after, beforeEach } from 'node:test'
import assert from 'node:assert/strict'
import { startServer, request } from './helpers.js'
import { prisma } from '../src/db.js'
import { deleteExpiredPositions, KEEP_MS } from '../src/features/water/positions.js'

const realFetch = globalThis.fetch
let upstream
let server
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

before(async () => { server = await startServer() })
after(async () => {
  globalThis.fetch = realFetch
  await prisma.waterPosition.deleteMany({ where: { mmsi: { in: ['123456789', '234567890', '345678901', '456789012'] } } })
  return server.close()
})
beforeEach(async () => {
  upstream = () => collection([])
  await prisma.waterPosition.deleteMany({ where: { mmsi: { in: ['123456789', '234567890', '345678901', '456789012'] } } })
})

test('stores visible-area positions and the vessel fields used by the map and details card', async () => {
  const seen = '2026-12-25T09:00:00.000Z'
  upstream = () => collection([fixture({
    mmsi: '123456789',
    name: 'Cargo One',
    type: 70,
    sog: 12.3,
    cog: 198,
    destination: 'Rotterdam',
    seen,
  })])

  const response = await sendArea(nextArea())
  assert.equal(response.status, 200)

  const row = await prisma.waterPosition.findUnique({
    where: { mmsi_observedAt: { mmsi: '123456789', observedAt: new Date(seen) } },
  })
  assert.deepEqual(
    [row.name, row.typeCode, row.latitude, row.longitude, row.speed, row.course, row.destination],
    ['Cargo One', 70, 60.1, 24.95, 12.3, 198, 'Rotterdam'],
  )
})

test('repeated feed responses do not store the same AIS report twice', async () => {
  const seen = '2026-12-25T09:01:00.000Z'
  upstream = () => collection([fixture({ mmsi: '234567890', seen })])
  const bbox = nextArea()

  await sendArea(bbox)
  await sendArea(bbox)

  assert.equal(await prisma.waterPosition.count({ where: { mmsi: '234567890' } }), 1)
})

test('ignores vessels without a valid MMSI or geographic position', async () => {
  upstream = () => collection([
    fixture({ mmsi: 'bad-mmsi', seen: '2026-12-25T09:01:30.000Z' }),
    {
      ...fixture({ mmsi: '234567890', seen: '2026-12-25T09:01:30.000Z' }),
      geometry: { type: 'Point', coordinates: [190, 60] },
    },
  ])

  const response = await sendArea(nextArea())
  assert.equal(response.status, 200)
  assert.equal(await prisma.waterPosition.count({ where: { mmsi: '234567890' } }), 0)
})

test('selected-ship details fill in destination on the matching position report', async () => {
  const seen = '2026-12-25T09:02:00.000Z'
  upstream = (url) => url.endsWith('/vessels/345678901')
    ? fixture({ mmsi: '345678901', name: 'Passenger One', seen, particulars: { destination: 'Oslo' } })
    : collection([fixture({ mmsi: '345678901', name: 'Passenger One', seen })])

  await sendArea(nextArea())
  const details = await request(server.url, 'GET', '/api/water/vessels/345678901')
  assert.equal(details.status, 200)

  const rows = await prisma.waterPosition.findMany({ where: { mmsi: '345678901' } })
  assert.equal(rows.length, 1)
  assert.equal(rows[0].destination, 'Oslo')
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
