// Starts the server.
if (!process.env.JWT_SECRET) {
  console.error('JWT_SECRET is not set. Copy .env.example to .env and fill it in.')
  process.exit(1)
}

// Imported after the check, because loading Prisma can read .env by itself.
const { createServer } = await import('node:http')
const { setDefaultAutoSelectFamilyAttemptTimeout } = await import('node:net')
const { app } = await import('./app.js')
const { startRecorder } = await import('./features/air/recorder.js')
const { startPositionCleanup } = await import('./features/water/positions.js')
const { startWaterZoneSampler } = await import('./features/water/sampler.js')
const { startLive } = await import('./shared/live.js')
const { startCleanUp } = await import('./shared/notifications.js')

// How long to wait for another service, such as a feed, to accept a connection. Node gives up
// after 250 ms, and the ship feed is about that far from Render in Singapore.
setDefaultAutoSelectFamilyAttemptTimeout(2000)

const port = process.env.PORT || 3000
const server = createServer(app)
// Render's proxy keeps connections open and uses them again. Node closes an idle one after 5
// seconds, and a request that arrives at that moment fails. So keep them open for longer.
server.keepAliveTimeout = 120_000
server.headersTimeout = 125_000
startLive(server) // tells open pages when something changed
server.listen(port, () => {
  console.log(`Earth Pulse server on http://localhost:${port}`)
  startCleanUp() // deletes notifications older than a week
  startRecorder() // Air: saves where watched aircraft are, once a minute
  startPositionCleanup() // Water: deletes vessel positions older than a week
  startWaterZoneSampler() // Water: samples saved zones and logs observed crossings
})
