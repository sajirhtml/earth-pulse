// Land's saved places, routes, trips and share links.
import { test, before, after, beforeEach } from 'node:test'
import assert from 'node:assert/strict'
import { addAccount, request, startServer } from './helpers.js'
import { prisma } from '../src/db.js'
import { createRouteHandler, routeOnRoadNetwork } from '../src/features/land/routeController.js'

let server
let ana
let ben
const send = (method, path, body, who = ana) => request(server.url, method, `/api/land${path}`, body, who?.cookie)

before(async () => {
  server = await startServer()
  ana = await addAccount(server, 'ana-land')
  ben = await addAccount(server, 'ben-land')
})
after(() => server.close())
beforeEach(async () => {
  const mine = { where: { userId: { in: [ana.id, ben.id] } } }
  await Promise.all([prisma.landPlace.deleteMany(mine), prisma.landTrip.deleteMany(mine), prisma.landShare.deleteMany(mine)])
})

const HOME = { name: 'Home', category: 'home', latitude: 23.78, longitude: 90.4 }
const TRIP = {
  startedAt: '2026-12-30T10:00:00.000Z',
  endedAt: '2026-12-30T10:06:00.000Z',
  distance: 1000,
  path: [[90.4, 23.78], [90.41, 23.78]],
}

test('places, routes, trips and share links need a login', async () => {
  for (const path of ['/places', '/route?from=1&to=2', '/trips', '/shares']) {
    assert.equal((await send('GET', path, undefined, null)).status, 401, path)
  }
})

test('a place keeps its type, and only its owner sees or deletes it', async () => {
  const { status, body } = await send('POST', '/places', HOME)
  assert.equal(status, 201)
  assert.equal(body.place.category, 'home')
  assert.equal((await send('GET', '/places')).body.places.length, 1)
  assert.equal((await send('GET', '/places', undefined, ben)).body.places.length, 0)
  assert.equal((await send('DELETE', `/places/${body.place.id}`, undefined, ben)).status, 403)
  assert.equal((await send('DELETE', `/places/${body.place.id}`)).status, 204)
})

test('a trip gets its average speed, and the 101st is refused', async () => {
  const { status, body } = await send('POST', '/trips', TRIP)
  assert.equal(status, 201)
  assert.equal(body.trip.averageSpeedKmh, 10)
  await prisma.landTrip.createMany({
    data: Array.from({ length: 99 }, () => ({ ...TRIP, path: JSON.stringify(TRIP.path), userId: ana.id })),
  })
  assert.equal((await send('POST', '/trips', TRIP)).status, 400)
  assert.equal((await send('POST', '/trips', TRIP, ben)).status, 201)
})

test('a share link shows the position to anyone until it runs out', async () => {
  const { body } = await send('POST', '/shares', { hours: 1, latitude: 23.78, longitude: 90.4, accuracy: 10 })
  const link = `/shared/${body.share.token}`
  await send('PUT', '/shares/location', { latitude: 23.79, longitude: 90.41, accuracy: 5 })
  const seen = await send('GET', link, undefined, null)
  assert.equal(seen.status, 200)
  assert.equal(seen.body.share.latitude, 23.79)
  assert.equal(seen.body.share.email, undefined)
  assert.equal((await send('DELETE', `/shares/${body.share.id}`, undefined, ben)).status, 403)
  await prisma.landShare.update({ where: { id: body.share.id }, data: { expiresAt: new Date(Date.now() - 1000) } })
  assert.equal((await send('GET', link, undefined, null)).status, 404)
})

// One stored road of about 5 km, and places near it.
const ROAD = { speedKmh: 20, freeFlowKmh: 40, coordinates: [[90.4, 23.78], [90.45, 23.78]] }

test('a route uses the stored roads when they are on the way', () => {
  const route = routeOnRoadNetwork({ longitude: 90.401, latitude: 23.781 }, { longitude: 90.449, latitude: 23.781 }, [ROAD])
  assert.equal(route.provider, 'local-network')
  assert.ok(route.trafficDelaySeconds > 0)
})

test('two places close together, far from the stored roads, get a short route', () => {
  const route = routeOnRoadNetwork({ longitude: 90.4, latitude: 23.81 }, { longitude: 90.405, latitude: 23.81 }, [ROAD])
  assert.equal(route.provider, 'estimate')
  assert.ok(route.distanceMeters < 1000, `${route.distanceMeters} m`)
})

test('planned routes count towards the daily TomTom limit, and fall back when it is used up', async () => {
  const [from, to] = await Promise.all([
    prisma.landPlace.create({ data: { ...HOME, userId: ana.id } }),
    prisma.landPlace.create({ data: { ...HOME, name: 'Campus', longitude: 90.44, userId: ana.id } }),
  ])
  let left = 1
  let asked = 0
  const planRoute = createRouteHandler({
    getTomTomKey: () => 'key',
    reserveRequest: () => left-- > 0,
    hasLiveTraffic: async () => false, // TomTom knows the roads here, but has no traffic for them
    fetchImpl: async () => {
      asked += 1
      return Response.json({
        routes: [{
          summary: { lengthInMeters: 4500, travelTimeInSeconds: 900, trafficDelayInSeconds: 60 },
          legs: [{ points: [{ latitude: 23.78, longitude: 90.4 }, { latitude: 23.78, longitude: 90.44 }] }],
        }],
      })
    },
  })
  const plan = async () => {
    let answer
    await planRoute({ query: { from: from.id, to: to.id }, user: ana }, { json: (body) => { answer = body } })
    assert.equal(answer.route.liveTraffic, false)
    return answer.route.provider
  }
  assert.equal(await plan(), 'tomtom')
  assert.notEqual(await plan(), 'tomtom')
  assert.equal(asked, 1)
})
