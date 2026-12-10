import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { existsSync } from 'node:fs'
import { startServer, request } from './helpers.js'

let server
before(async () => { server = await startServer() })
after(() => server.close())

// The React app has to be built (npm run build in the project root) for the second test.
const notBuilt = !existsSync(new URL('../../dist/index.html', import.meta.url))

test('unknown API paths get a JSON 404', async () => {
  const res = await request(server.url, 'GET', '/api/nope')
  assert.equal(res.status, 404)
  assert.ok(res.body.error)
})

test('any other path gets the React app', { skip: notBuilt }, async () => {
  const res = await fetch(`${server.url}/some/page`)
  assert.equal(res.status, 200)
  assert.match(res.headers.get('content-type'), /text\/html/)
})
