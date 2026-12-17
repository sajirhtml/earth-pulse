// For demos: starts the server as if adsb.fi and adsb.lol were both down, to show the map
// falling back to the saved snapshots (snapshots.js). Map tiles and the Water and Land
// feeds still work. Stop the normal server first, then run in server/:
//
//   npm run demo:feeds-down
//
// Look at an area once with the normal server first, so there is a snapshot to show.
const realFetch = globalThis.fetch
globalThis.fetch = (url, options) =>
  /^https:\/\/[^/]*adsb\.(fi|lol)\//.test(String(url))
    ? Promise.reject(new Error('the aircraft feeds are switched off for this demo'))
    : realFetch(url, options)

console.warn('Demo: the aircraft feeds are switched off; the map will show saved snapshots.')
