import { test, before, after, beforeEach } from 'node:test'
import assert from 'node:assert/strict'
import { startServer, request } from './helpers.js'
import { prisma } from '../src/db.js'

const realFetch = globalThis.fetch
let calls
let upstream
// Requests to our own server go through; requests to the aircraft feeds are faked.
globalThis.fetch = (url, options) => {
  if (String(url).startsWith('http://127.0.0.1')) return realFetch(url, options)
  calls.push(String(url))
  return upstream(String(url))
}
const answer = (body) => Promise.resolve(new Response(JSON.stringify(body)))

// Live answers are saved as snapshots (snapshots.js). Remove the ones these fake answers
// make, so they never stand in for real aircraft on the developer's own map.
const startedAt = new Date()
const removeTestSnapshots = () => prisma.airSnapshot.deleteMany({ where: { fetchedAt: { gte: startedAt } } })

let server
before(async () => { server = await startServer() })
after(async () => {
  globalThis.fetch = realFetch
  await removeTestSnapshots()
  return server.close()
})
beforeEach(() => { calls = []; upstream = () => answer({ aircraft: [{ hex: 'abc' }] }) })

const get = (query) => request(server.url, 'GET', `/api/air/aircraft?${query}`)

test('returns aircraft and which feed they came from, and reuses the answer', async () => {
  const first = await get('lat=23.8&lon=90.4&radius=100')
  assert.deepEqual(first.body, { source: 'adsb.fi', aircraft: [{ hex: 'abc' }] })
  await get('lat=23.8&lon=90.4&radius=100')
  assert.equal(calls.length, 1)
})

// How long ago our server got the answer it sends, in milliseconds (see reply in controller.js).
async function askForAge(query) {
  const response = await realFetch(`${server.url}/api/air/aircraft?${query}`)
  return { age: Number(response.headers.get('x-answer-age') ?? NaN), text: await response.text() }
}
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

test('a repeated answer says how old it is, and is otherwise the same', async () => {
  const first = await askForAge('lat=-41&lon=71&radius=100')
  await wait(400)
  const second = await askForAge('lat=-41&lon=71&radius=100')
  assert.equal(calls.length, 1)
  assert.equal(second.text, first.text)
  assert.ok(second.age - first.age >= 350, `first ${first.age} ms, second ${second.age} ms`)
})

test('the time a slow feed takes does not count as age', async () => {
  upstream = async () => {
    await wait(600)
    return answer({ aircraft: [] })
  }
  const { age } = await askForAge('lat=-42&lon=72&radius=100')
  assert.ok(age >= 0 && age < 400, `${age} ms`)
})

test('visitors looking at nearly the same place share one request', async () => {
  await get('lat=33.801&lon=70.412&radius=100')
  await get('lat=33.774&lon=70.388&radius=90') // a few km away, slightly different screen
  assert.equal(calls.length, 1)
  // The shared circle is centred on a half-degree grid and widened to still cover both.
  assert.equal(calls[0], 'https://opendata.adsb.fi/api/v2/lat/34/lon/70.5/dist/125')
})

test('the widened circle never exceeds the feeds\' 250 limit', async () => {
  await get('lat=-40&lon=-40&radius=240')
  assert.match(calls[0], /\/dist\/250$/)
})

test('falls back to adsb.lol', async () => {
  upstream = (url) => url.includes('adsb.fi')
    ? Promise.resolve(new Response('busy', { status: 429 }))
    : answer({ ac: [{ hex: 'def' }] })
  const res = await get('lat=10&lon=10&radius=100')
  assert.deepEqual(res.body, { source: 'adsb.lol', aircraft: [{ hex: 'def' }] })
})

test('502 when both feeds fail and nothing is saved, and the failure is not cached', async () => {
  await prisma.airSnapshot.deleteMany({ where: { latitude: 20, longitude: 20 } })
  upstream = () => Promise.reject(new Error('offline'))
  assert.equal((await get('lat=20&lon=20&radius=100')).status, 502)
  assert.equal((await get('lat=20&lon=20&radius=100')).status, 502)
  assert.equal(calls.length, 4)
})

const search = (q) => request(server.url, 'GET', `/api/air/search?q=${encodeURIComponent(q)}`)
const found = () => answer({ ac: [{ hex: '896615' }] })
const nothing = () => answer({ ac: [] })

test('search looks a callsign up worldwide, ignoring spaces and capitals', async () => {
  upstream = found
  const res = await search(' uae 9825 ')
  assert.deepEqual(res.body, { source: 'adsb.fi', aircraft: [{ hex: '896615' }] })
  assert.deepEqual(calls, ['https://opendata.adsb.fi/api/v2/callsign/UAE9825'])
})

test('search treats text with a hyphen as a registration', async () => {
  upstream = found
  await search('a6-efw')
  assert.deepEqual(calls, ['https://opendata.adsb.fi/api/v2/registration/A6-EFW'])
})

test('six hex characters are tried as an ICAO address, then as a callsign', async () => {
  upstream = (url) => (url.includes('/callsign/') ? found() : nothing())
  const res = await search('abc123')
  assert.equal(res.body.aircraft.length, 1)
  assert.deepEqual(calls, [
    'https://opendata.adsb.fi/api/v2/hex/ABC123',
    'https://opendata.adsb.fi/api/v2/callsign/ABC123',
  ])
})

test('other text is tried as a callsign, then as a registration', async () => {
  upstream = nothing
  const res = await search('N12345')
  assert.equal(res.status, 200)
  assert.deepEqual(res.body.aircraft, [])
  assert.deepEqual(calls, [
    'https://opendata.adsb.fi/api/v2/callsign/N12345',
    'https://opendata.adsb.fi/api/v2/registration/N12345',
  ])
})

test('search falls back to adsb.lol, which spells the registration path differently', async () => {
  upstream = (url) => url.includes('adsb.fi')
    ? Promise.resolve(new Response('busy', { status: 429 }))
    : found()
  const res = await search('G-JZHO')
  assert.equal(res.body.source, 'adsb.lol')
  assert.equal(calls[1], 'https://api.adsb.lol/v2/reg/G-JZHO')
})

test('the same search twice asks the feed once', async () => {
  upstream = found
  await search('QTR638')
  await search('qtr638')
  assert.equal(calls.length, 1)
})

test('search text that is not a callsign, address or registration gets 400', async () => {
  for (const q of ['', 'A', 'ABCDEFGHIJK', '../hex/abc', 'AB%', 'BB?x=1']) {
    assert.equal((await search(q)).status, 400, q)
  }
  assert.equal((await request(server.url, 'GET', '/api/air/search')).status, 400)
  assert.equal(calls.length, 0)
})

test('one aircraft can be asked for by its ICAO address, for following it', async () => {
  upstream = found
  const res = await request(server.url, 'GET', '/api/air/aircraft/4070e3')
  assert.deepEqual(res.body, { source: 'adsb.fi', aircraft: [{ hex: '896615' }] })
  assert.deepEqual(calls, ['https://opendata.adsb.fi/api/v2/hex/4070E3'])
})

test('an ICAO address must be six hex characters', async () => {
  for (const hex of ['abc', 'zzzzzz', '1234567']) {
    assert.equal((await request(server.url, 'GET', `/api/air/aircraft/${hex}`)).status, 400, hex)
  }
  assert.equal(calls.length, 0)
})

test('502 when no feed can answer a search', async () => {
  upstream = () => Promise.reject(new Error('offline'))
  assert.equal((await search('BAW117')).status, 502)
  assert.equal((await request(server.url, 'GET', '/api/air/aircraft/AAAAAA')).status, 502)
})

test('bad input gets 400 and never reaches the feeds', async () => {
  for (const query of ['', 'lat=abc&lon=1&radius=5', 'lat=&lon=0&radius=5', 'lat=91&lon=0&radius=5',
    'lat=0&lon=181&radius=5', 'lat=0&lon=0&radius=0', 'lat=0&lon=0&radius=251']) {
    assert.equal((await get(query)).status, 400, query)
  }
  assert.equal(calls.length, 0)
})

const busy = () => Promise.resolve(new Response('busy', { status: 429 }))

test('when both feeds are busy, it waits a moment and asks again', async () => {
  upstream = () => (calls.length <= 2 ? busy() : answer({ aircraft: [{ hex: 'def' }] }))
  const { status, body } = await get('lat=-43&lon=73&radius=100')
  assert.equal(status, 200)
  assert.deepEqual(body, { source: 'adsb.fi', aircraft: [{ hex: 'def' }] })
  assert.equal(calls.length, 3)
})

test('it gives up on busy feeds after three rounds', async () => {
  upstream = busy
  assert.equal((await get('lat=-60&lon=-120&radius=100')).status, 502)
  assert.equal(calls.length, 6)
})

test('a feed that is broken, and not busy, is not asked again', async () => {
  upstream = () => Promise.resolve(new Response('broken', { status: 500 }))
  assert.equal((await get('lat=-60&lon=150&radius=100')).status, 502)
  assert.equal(calls.length, 2)
})
