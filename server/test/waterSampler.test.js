import { test, before, after, beforeEach } from 'node:test'
import assert from 'node:assert/strict'
import { addAccount, startServer, request } from './helpers.js'
import { prisma } from '../src/db.js'
import { sampleWaterZones, SAMPLE_INTERVAL_MS, vesselCategory } from '../src/features/water/sampler.js'
import { boundsFor, pointInPolygon } from '../src/features/water/zoneGeometry.js'

const realFetch = globalThis.fetch
let payload
let server
let ana
let ben

globalThis.fetch = (url, options) => {
  if (String(url).startsWith('http://127.0.0.1')) return realFetch(url, options)
  return Promise.resolve(new Response(JSON.stringify(payload)))
}

const send = (method, path, body, cookie) => request(server.url, method, `/api/water${path}`, body, cookie)
const ship = (mmsi, coordinates, type, observedAt, name = '') => ({
  type: 'Feature',
  geometry: { type: 'Point', coordinates },
  properties: { mmsi, name, type, seen: new Date(observedAt).toISOString() },
})
const collection = (features) => ({ type: 'FeatureCollection', features })

before(async () => {
  server = await startServer()
  ana = await addAccount(server, 'water-sampler-ana')
  ben = await addAccount(server, 'water-sampler-ben')
})
after(async () => {
  globalThis.fetch = realFetch
  await server.close()
})
beforeEach(async () => {
  payload = collection([])
  await prisma.waterZone.deleteMany({ where: { userId: { in: [ana.id, ben.id] } } })
  await prisma.waterWatchlist.deleteMany({ where: { userId: { in: [ana.id, ben.id] } } })
  await prisma.notification.deleteMany({ where: { userId: { in: [ana.id, ben.id] }, module: 'water' } })
})

test('polygon detection includes its edge and classifies AIS vessel types', () => {
  const square = [[0, 0], [1, 0], [1, 1], [0, 1]]
  assert.equal(pointInPolygon([0.5, 0.5], square), true)
  assert.equal(pointInPolygon([1, 0.5], square), true)
  assert.equal(pointInPolygon([1.1, 0.5], square), false)
  assert.equal(vesselCategory(30), 'fishing')
  assert.equal(vesselCategory(65), 'passenger')
  assert.equal(vesselCategory(70), 'cargo')
  assert.equal(vesselCategory(80), 'tanker')
  assert.equal(vesselCategory(40), 'other')
  assert.equal(vesselCategory(null), 'unknown')
  assert.throws(() => boundsFor([[0, 0], [11, 0], [11, 11]]), /100-square-degree/)
})

test('zone scans count vessel types, log observed crossings, and notify only for watched vessels', async () => {
  const zone = await prisma.waterZone.create({
    data: { userId: ana.id, name: 'Harbor', corners: JSON.stringify([[0, 0], [1, 0], [1, 1], [0, 1]]) },
  })
  await prisma.waterWatchlist.create({ data: { userId: ana.id, mmsi: '111111111', name: 'Cargo One' } })
  const firstAt = Date.now() - 3 * SAMPLE_INTERVAL_MS

  payload = collection([
    ship('111111111', [0.5, 0.5], 70, firstAt, 'Cargo One'),
    ship('222222222', [0.7, 0.7], 30, firstAt, 'Fishing One'),
    ship('333333333', [0.6, 0.6], 80, firstAt, 'Tanker One'),
  ])
  await sampleWaterZones(firstAt)
  assert.equal(await prisma.waterZoneEvent.count({ where: { zoneId: zone.id } }), 0)
  const firstChart = await send('GET', `/zones/${zone.id}/traffic`, undefined, ana.cookie)
  assert.equal(firstChart.status, 200)
  assert.equal(firstChart.body.samples[0].cargo, 1)
  assert.equal(firstChart.body.samples[0].fishing, 1)
  assert.equal(firstChart.body.samples[0].tanker, 1)

  const leftAt = firstAt + SAMPLE_INTERVAL_MS
  payload = collection([
    ship('111111111', [1.05, 0.5], 70, leftAt, 'Cargo One'),
    ship('222222222', [0.7, 0.7], 30, leftAt, 'Fishing One'),
    ship('333333333', [0.6, 1.05], 80, leftAt, 'Tanker One'),
  ])
  await sampleWaterZones(leftAt)
  const enterAt = leftAt + SAMPLE_INTERVAL_MS
  payload = collection([
    ship('111111111', [0.5, 0.5], 70, enterAt, 'Cargo One'),
    ship('222222222', [0.7, 0.7], 30, enterAt, 'Fishing One'),
    ship('333333333', [0.6, 1.05], 80, enterAt, 'Tanker One'),
  ])
  await sampleWaterZones(enterAt)

  const events = await send('GET', `/zones/${zone.id}/events`, undefined, ana.cookie)
  assert.deepEqual(
    events.body.events.map(({ mmsi, event }) => `${mmsi}:${event}`).sort(),
    ['111111111:ENTER', '111111111:EXIT', '333333333:EXIT'].sort(),
  )
  assert.deepEqual(
    (await prisma.notification.findMany({ where: { userId: ana.id, module: 'water', target: '111111111' } }))
      .map((item) => item.title)
      .sort(),
    ['Watched vessel entered Harbor', 'Watched vessel left Harbor'].sort(),
  )
  assert.equal(await prisma.notification.count({ where: { userId: ana.id, module: 'water', target: '333333333' } }), 0)
  assert.equal((await send('GET', `/zones/${zone.id}/events`, undefined, ben.cookie)).status, 404)
})

test('a ship missing from the first check does not enter, but an outside ship entering does', async () => {
  const zone = await prisma.waterZone.create({
    data: { userId: ana.id, name: 'Entry harbor', corners: JSON.stringify([[0, 0], [1, 0], [1, 1], [0, 1]]) },
  })
  const firstAt = Date.now() - 3 * SAMPLE_INTERVAL_MS
  payload = collection([
    ship('111111111', [1.05, 0.5], 70, firstAt, 'Outside One'),
    ship('222222222', [1.05, 0.5], 30, firstAt, 'Outside Two'),
  ])
  await sampleWaterZones(firstAt)

  const secondAt = firstAt + SAMPLE_INTERVAL_MS
  payload = collection([
    ship('111111111', [0.5, 0.5], 70, secondAt, 'Outside One'),
    ship('222222222', [0.5, 0.5], 30, secondAt, 'Outside Two'),
    ship('333333333', [0.5, 0.5], 80, secondAt, 'New Inside'),
  ])
  await sampleWaterZones(secondAt)

  const events = await prisma.waterZoneEvent.findMany({ where: { zoneId: zone.id }, orderBy: { mmsi: 'asc' } })
  assert.deepEqual(events.map(({ mmsi, event }) => `${mmsi}:${event}`), ['111111111:ENTER', '222222222:ENTER'])
  assert.equal(events.some(({ mmsi }) => mmsi === '333333333'), false)
})

test('a redraw during a running check skips saving the old-shaped answer', async () => {
  const zone = await prisma.waterZone.create({
    data: { userId: ana.id, name: 'Changing harbor', corners: JSON.stringify([[0, 0], [1, 0], [1, 1], [0, 1]]) },
  })
  const firstAt = Date.now() - 3 * SAMPLE_INTERVAL_MS
  payload = collection([ship('111111111', [1.05, 0.5], 70, firstAt, 'Outside One')])
  await sampleWaterZones(firstAt)

  let releaseFetch
  const fetchBlocked = new Promise((resolve) => { releaseFetch = resolve })
  globalThis.fetch = (url, options) => {
    if (String(url).startsWith('http://127.0.0.1')) return realFetch(url, options)
    return fetchBlocked.then(() => new Response(JSON.stringify(payload)))
  }
  const secondAt = firstAt + SAMPLE_INTERVAL_MS
  payload = collection([ship('111111111', [0.5, 0.5], 70, secondAt, 'Outside One')])
  const checking = sampleWaterZones(secondAt)
  await new Promise((resolve) => setImmediate(resolve))
  let redraw
  try {
    redraw = await send('PUT', `/zones/${zone.id}`, {
      name: 'Changed harbor',
      corners: [[1, 0], [2, 0], [2, 1], [1, 1]],
    }, ana.cookie)
  } finally {
    releaseFetch()
    await checking
    globalThis.fetch = (url, options) => {
      if (String(url).startsWith('http://127.0.0.1')) return realFetch(url, options)
      return Promise.resolve(new Response(JSON.stringify(payload)))
    }
  }
  assert.equal(redraw.status, 200)

  assert.equal(await prisma.waterZoneEvent.count({ where: { zoneId: zone.id } }), 0)
  assert.equal(await prisma.waterZoneTrafficSample.count({ where: { zoneId: zone.id } }), 0)
  assert.equal(await prisma.waterZonePresence.count({ where: { zoneId: zone.id } }), 0)
})

test('redrawing a zone clears its old baseline so unchanged ships do not cause false crossings', async () => {
  const zone = await prisma.waterZone.create({
    data: { userId: ana.id, name: 'Old harbor', corners: JSON.stringify([[0, 0], [1, 0], [1, 1], [0, 1]]) },
  })
  await prisma.waterWatchlist.createMany({
    data: [
      { userId: ana.id, mmsi: '111111111', name: 'Cargo One' },
      { userId: ana.id, mmsi: '222222222', name: 'Fishing One' },
    ],
  })
  const firstAt = Date.now() - 3 * SAMPLE_INTERVAL_MS
  payload = collection([
    ship('111111111', [0.5, 0.5], 70, firstAt, 'Cargo One'),
    ship('222222222', [1.05, 0.5], 30, firstAt, 'Fishing One'),
  ])
  await sampleWaterZones(firstAt)

  const redraw = await send('PUT', `/zones/${zone.id}`, {
    name: 'New harbor',
    corners: [[1, 0], [2, 0], [2, 1], [1, 1]],
  }, ana.cookie)
  assert.equal(redraw.status, 200)
  assert.equal(await prisma.waterZonePresence.count({ where: { zoneId: zone.id } }), 0)
  assert.equal(await prisma.waterZoneTrafficSample.count({ where: { zoneId: zone.id } }), 0)

  const secondAt = firstAt + SAMPLE_INTERVAL_MS
  payload = collection([
    ship('111111111', [0.5, 0.5], 70, secondAt, 'Cargo One'),
    ship('222222222', [1.05, 0.5], 30, secondAt, 'Fishing One'),
  ])
  await sampleWaterZones(secondAt)
  assert.equal(await prisma.waterZoneEvent.count({ where: { zoneId: zone.id } }), 0)
  assert.equal(await prisma.notification.count({ where: { userId: ana.id, module: 'water' } }), 0)
  assert.equal(await prisma.waterZoneTrafficSample.count({ where: { zoneId: zone.id } }), 1)
})

test('a 10,000-vessel zone saves its presence and traffic sample without a transaction timeout', async () => {
  const zone = await prisma.waterZone.create({
    data: { userId: ana.id, name: 'Busy harbor', corners: JSON.stringify([[0, 0], [1, 0], [1, 1], [0, 1]]) },
  })
  const at = Date.now() - 3 * SAMPLE_INTERVAL_MS
  payload = collection(Array.from({ length: 10000 }, (_, index) =>
    ship(String(100000000 + index), [0.5, 0.5], 70, at, `Cargo ${index}`)))

  await sampleWaterZones(at)
  assert.equal(await prisma.waterZonePresence.count({ where: { zoneId: zone.id } }), 10000)
  assert.equal(await prisma.waterZoneTrafficSample.count({ where: { zoneId: zone.id } }), 1)
  assert.equal(await prisma.waterZoneEvent.count({ where: { zoneId: zone.id } }), 0)
})
