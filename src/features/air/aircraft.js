import { unwrap } from './trail.js'

export const DEMO_AIRCRAFT = [
  {
    icao24: 'A1B2C3',
    callsign: 'BBC412',
    registration: 'S2-AHO',
    description: 'Boeing 737-800',
    longitude: 90.4125,
    latitude: 23.8103,
    altitude: 10900,
    speed: 218,
    heading: 42,
    verticalRate: 0,
    squawk: '4521',
    onGround: false,
    lastContact: new Date(),
  },
  {
    icao24: 'C4D5E6',
    callsign: 'UAE186',
    registration: 'A6-EGA',
    description: 'Boeing 777-300ER',
    longitude: 88.3639,
    latitude: 22.5726,
    altitude: 7200,
    speed: 184,
    heading: 125,
    verticalRate: 4.2,
    squawk: '2234',
    onGround: false,
    lastContact: new Date(),
  },
  {
    icao24: 'F7A8B9',
    callsign: 'QTR638',
    registration: 'A7-BCA',
    description: 'Boeing 787-8',
    longitude: 91.7832,
    latitude: 24.8949,
    altitude: 2100,
    speed: 112,
    heading: 284,
    verticalRate: -12.5,
    squawk: '6102',
    onGround: false,
    lastContact: new Date(),
  },
  {
    icao24: 'D0E1F2',
    callsign: 'THA322',
    registration: 'HS-THB',
    description: 'Airbus A350-900',
    longitude: 92.9376,
    latitude: 19.076,
    altitude: 11800,
    speed: 235,
    heading: 198,
    verticalRate: 0,
    squawk: '7015',
    onGround: false,
    lastContact: new Date(),
  },
]

export const ALTITUDE_BANDS = [
  { id: 'low', label: 'Under 3 km', name: 'Low altitude', color: '#d9a35f' },
  { id: 'mid', label: '3–9 km', name: 'Mid altitude', color: '#6fc2c9' },
  { id: 'high', label: 'Over 9 km', name: 'High altitude', color: '#cfe3e4' },
]

export function altitudeBand(altitude) {
  if (altitude == null || altitude < 3000) return ALTITUDE_BANDS[0]
  if (altitude < 9000) return ALTITUDE_BANDS[1]
  return ALTITUDE_BANDS[2]
}

export function formatAltitude(altitude) {
  return altitude == null ? '—' : `${Math.round(altitude).toLocaleString()} m`
}

// m/s in, km/h out.
export function formatSpeed(speed) {
  return speed == null ? '—' : `${Math.round(speed * 3.6).toLocaleString()} km/h`
}

export function formatVerticalRate(rate) {
  if (rate == null) return '—'
  if (Math.abs(rate) < 0.5) return 'Level'
  const metresPerMinute = Math.round(rate * 60)
  return `${metresPerMinute > 0 ? '+' : ''}${metresPerMinute.toLocaleString()} m/min`
}

export function formatCoord(value, axis, digits = 2) {
  if (value == null) return { number: '—', hemisphere: '' }
  const hemisphere = axis === 'lat' ? (value >= 0 ? 'N' : 'S') : value >= 0 ? 'E' : 'W'
  return { number: `${Math.abs(value).toFixed(digits)}°`, hemisphere }
}

const NO_CALLSIGN = 'Unknown callsign' // shown on screen, never saved

/** The callsign to save, or '' if the aircraft isn't sending one. */
export const knownCallsign = ({ callsign }) => (callsign === NO_CALLSIGN ? '' : callsign)

// Unit conversions from the ADS-B feeds (feet, knots, feet per minute) to SI.
const FEET = 0.3048
const KNOTS = 1852 / 3600
const FEET_PER_MINUTE = FEET / 60
const NAUTICAL_MILE = 1852
const EARTH_RADIUS = 6371000

const finite = (value) => (typeof value === 'number' && Number.isFinite(value) ? value : null)

// "BOEING 737 MAX 8" -> "Boeing 737 Max 8". Words with digits ("A320", "737-800") stay as they are.
function titleCase(text) {
  return text.replace(/[A-Za-z]+/g, (word, offset, whole) =>
    /\d/.test(whole[offset - 1] ?? '') || /\d/.test(whole[offset + word.length] ?? '')
      ? word
      : word[0].toUpperCase() + word.slice(1).toLowerCase(),
  )
}

// One aircraft from a readsb-style feed (adsb.fi, adsb.lol). Field reference:
// https://github.com/wiedehopf/readsb/blob/dev/README-json.md
export function toAircraft(raw, now = Date.now()) {
  const longitude = finite(raw.lon)
  const latitude = finite(raw.lat)
  if (longitude == null || latitude == null) return null

  const onGround = raw.alt_baro === 'ground'
  const altitudeFeet = finite(raw.alt_geom) ?? finite(raw.alt_baro)
  const climbFeetPerMinute = finite(raw.geom_rate) ?? finite(raw.baro_rate)
  const speedKnots = finite(raw.gs)
  const secondsAgo = finite(raw.seen_pos) ?? finite(raw.seen)
  const type = raw.desc ? titleCase(raw.desc) : raw.t

  return {
    icao24: raw.hex?.replace(/^~/, '').toUpperCase() || 'UNKNOWN',
    callsign: raw.flight?.trim() || raw.r || NO_CALLSIGN,
    registration: raw.r || '',
    description: [type, raw.r].filter(Boolean).join(' · ') || 'Unknown aircraft type',
    longitude,
    latitude,
    altitude: altitudeFeet == null ? null : altitudeFeet * FEET,
    speed: speedKnots == null ? null : speedKnots * KNOTS,
    heading: finite(raw.track) ?? finite(raw.true_heading), // often missing on the ground
    verticalRate: climbFeetPerMinute == null ? null : climbFeetPerMinute * FEET_PER_MINUTE,
    squawk: raw.squawk || '—',
    onGround,
    lastContact: secondsAgo == null ? null : new Date(now - secondsAgo * 1000),
  }
}

export const clamp = (value, min, max) => Math.min(max, Math.max(min, value))
/** Any angle as one from -180 to 180: 190° east is 170° west, and a turn of 350° is one of 10° the other way. */
export const wrap180 = (degrees) => ((((degrees + 180) % 360) + 360) % 360) - 180

// A zoomed-out globe can report bounds past ±180° longitude.
function clampBounds(bounds) {
  const west = bounds.getWest()
  const east = bounds.getEast()
  const wrapsWorld = east - west >= 360
  return {
    south: clamp(bounds.getSouth(), -90, 90),
    north: clamp(bounds.getNorth(), -90, 90),
    west: wrapsWorld ? -180 : clamp(west, -180, 180),
    east: wrapsWorld ? 180 : clamp(east, -180, 180),
  }
}

// Great-circle distance in metres.
export function distanceMeters([lng1, lat1], [lng2, lat2]) {
  const toRad = Math.PI / 180
  const dLat = (lat2 - lat1) * toRad
  const dLng = (lng2 - lng1) * toRad
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(lat1 * toRad) * Math.cos(lat2 * toRad) * Math.sin(dLng / 2) ** 2
  return 2 * EARTH_RADIUS * Math.asin(Math.min(1, Math.sqrt(a)))
}

// Both feeds answer "aircraft within N nautical miles of a point", up to 250 nm.
const MAX_RADIUS_NM = 250

// The circle to ask for: centred on the view and reaching its farthest corner, capped at
// 250 nm. When zoomed far out this covers only the middle of the globe, not the whole view.
export function viewQuery({ bounds, center }) {
  const lng = wrap180(center.lng)
  const lat = clamp(center.lat, -90, 90)
  const { south, north, west, east } = clampBounds(bounds)
  const corners = [[west, north], [east, north], [west, south], [east, south]]
  const reach = Math.max(...corners.map((corner) => distanceMeters([lng, lat], corner)))
  return {
    lat: Number(lat.toFixed(3)),
    lon: Number(lng.toFixed(3)),
    radiusNm: clamp(Math.ceil(reach / NAUTICAL_MILE), 1, MAX_RADIUS_NM),
  }
}

// True when circle `outer` contains circle `inner`, so its answer already covers that view.
export function queryCovers(outer, inner) {
  const gap = distanceMeters([outer.lon, outer.lat], [inner.lon, inner.lat]) / NAUTICAL_MILE
  return gap + inner.radiusNm <= outer.radiusNm
}

// The server sends the same answer again for up to 15 seconds (AREA_CACHE_MS in feeds.js). "Seen 2
// seconds ago" counts from when the server got it, so that's the time to read it with: otherwise old
// positions look new, and planes fly backwards. The time is only as exact as the connection is quick.
// So the last answers are kept too, and one with the same text gives exactly the same aircraft again.
const REPEATS_MS = 15000
const recentAnswers = new Map() // the text -> what readAnswer made of it

/** The aircraft in an answer from our server. `now` is when the server got it from the feed, and so is receivedAt. */
export function readAnswer(text, now = Date.now()) {
  for (const [oldText, { receivedAt }] of recentAnswers) {
    if (now - receivedAt >= REPEATS_MS) recentAnswers.delete(oldText)
  }

  if (!recentAnswers.has(text)) {
    const { source, aircraft, stale, fetchedAt } = JSON.parse(text)
    recentAnswers.set(text, {
      // live: this is where it was at lastContact, and it's flying on (glide.js)
      aircraft: aircraft.map((raw) => toAircraft(raw, now)).filter(Boolean).map((item) => ({ ...item, live: !stale })),
      source,
      stale: stale === true,
      fetchedAt: fetchedAt ? new Date(fetchedAt) : null,
      receivedAt: new Date(now),
    })
  }
  return recentAnswers.get(text)
}

// Our server asks the ADS-B feeds (server/src/features/air/feeds.js) and says which
// one answered. The timeout is longer than the server's two feed timeouts together.
// When both feeds are down, an area answer may be the last one the server saved instead
// (server/src/features/air/snapshots.js): then stale is true and fetchedAt says when it was live.
async function fetchFromServer(url, signal) {
  const response = await fetch(url, { signal: AbortSignal.any([signal, AbortSignal.timeout(30000)]) })
  if (!response.ok) throw new Error(`The server returned ${response.status}`)
  const age = Number(response.headers.get('X-Answer-Age')) || 0 // milliseconds; none on saved positions
  const answeredAt = Date.now() - age // before the text is in, which can take a while
  return readAnswer(await response.text(), answeredAt)
}

/** The top-bar notice when the map shows positions the server saved, because the feeds are down. */
export function savedPositionsMessage(fetchedAt, now = Date.now()) {
  const minutes = Math.floor((now - fetchedAt.getTime()) / 60000)
  const age = minutes < 1 ? 'less than a minute' : minutes < 60 ? `${minutes} min` : `${Math.floor(minutes / 60)} h`
  return `Live air feed unavailable, showing positions from ${age} ago`
}

/**
 * The notice when the server has nothing for the area either, so the planes from before stay on the
 * map. `updatedAt` is when they were live, or null if it's still the demo traffic.
 */
export const outageMessage = (updatedAt, now) =>
  updatedAt ? savedPositionsMessage(updatedAt, now) : 'Live air feed unavailable, showing demo traffic'

/** Every aircraft in a circle. */
export function fetchAircraft({ lat, lon, radiusNm }, signal) {
  return fetchFromServer(`/api/air/aircraft?lat=${lat}&lon=${lon}&radius=${radiusNm}`, signal)
}

/** Aircraft anywhere in the world matching a complete callsign, ICAO address or registration. */
export function searchWorldwide(text, signal) {
  return fetchFromServer(`/api/air/search?q=${encodeURIComponent(text)}`, signal)
}

/** Where the logged-in user's saved aircraft are now. Ones not broadcasting are left out. */
export function fetchWatchedAircraft(signal) {
  return fetchFromServer('/api/air/watchlist/live', signal)
}

/** Where one aircraft is now. The list is empty if it has stopped broadcasting. */
export function fetchOneAircraft(icao24, signal) {
  return fetchFromServer(`/api/air/aircraft/${encodeURIComponent(icao24)}`, signal)
}

// Closest aircraft to a point, by squared degree distance (good enough for picking).
export function nearestAircraft(aircraft, [lng, lat]) {
  let best = null
  let bestDistance = Infinity
  for (const item of aircraft) {
    const dLng = ((item.longitude - lng + 540) % 360) - 180
    const distance = dLng * dLng * Math.cos((lat * Math.PI) / 180) ** 2 + (item.latitude - lat) ** 2
    if (distance < bestDistance) {
      best = item
      bestDistance = distance
    }
  }
  return best
}

const EMERGENCY_SQUAWKS = {
  7500: 'unlawful interference',
  7600: 'radio failure',
  7700: 'general emergency',
}

// Level planes report small climbs and descents too. In live traffic, a limit of 0.5 m/s called them
// climbing or descending 17% of the time, 2.5 m/s only 4%.
const LEVEL_RATE = 2.5

// The words for the card's title and its hint, chosen together so they can't contradict each other.
function describeClimb(rate) {
  if (rate == null) return { motion: 'flying at', climb: 'no vertical rate reported' }
  if (Math.abs(rate) < LEVEL_RATE) return { motion: 'cruising at', climb: 'holding level' }
  const direction = rate > 0 ? 'climbing' : 'descending'
  return { motion: `${direction} through`, climb: `${direction} ${Math.abs(Math.round(rate * 60)).toLocaleString()} m/min` }
}

// Only what the plane sends: "Heading 90° at 889 km/h", "At 889 km/h" or "Heading 90°".
function describeCourse({ heading, speed }) {
  const course = heading == null ? '' : `Heading ${Math.round(heading)}°`
  if (speed == null) return course || 'No heading or speed reported'
  return course ? `${course} at ${formatSpeed(speed)}` : `At ${formatSpeed(speed)}`
}

export function deriveAlert(aircraft, selected) {
  const emergency = aircraft.find((item) => EMERGENCY_SQUAWKS[item.squawk])
  if (emergency) {
    return {
      level: 'critical',
      label: 'Critical',
      title: `${emergency.callsign} is squawking ${emergency.squawk}: ${EMERGENCY_SQUAWKS[emergency.squawk]}`,
      hint: `Reported at ${formatAltitude(emergency.altitude)}, ${formatSpeed(emergency.speed)}. Keep it selected to follow its track.`,
      target: emergency,
    }
  }

  if (!selected) {
    return {
      level: 'info',
      label: 'Standby',
      title: `${aircraft.length.toLocaleString()} aircraft in view, none selected`,
      hint: 'Select an aircraft on the globe to see its telemetry.',
      target: null,
    }
  }

  if (!selected.onGround && selected.altitude != null && selected.altitude < 3000 && (selected.verticalRate ?? 0) < -10) {
    return {
      level: 'warning',
      label: 'Watch',
      title: `${selected.callsign} is descending fast at low altitude`,
      hint: `${formatVerticalRate(selected.verticalRate)} at ${formatAltitude(selected.altitude)}. Most likely on final approach.`,
      target: selected,
    }
  }

  if (selected.onGround) {
    return {
      level: 'info',
      label: 'On ground',
      title: `${selected.callsign} is on the ground`,
      hint: selected.speed == null ? 'It isn’t reporting a speed.' : `Last reported moving at ${formatSpeed(selected.speed)}.`,
      target: selected,
    }
  }

  const { motion, climb } = describeClimb(selected.verticalRate)
  return {
    level: 'nominal',
    label: 'Nominal',
    title: `${selected.callsign} is ${motion} ${formatAltitude(selected.altitude)}`,
    hint: `${describeCourse(selected)}, ${climb}.`,
    target: selected,
  }
}

// Great-circle destination from a start point, bearing (deg) and distance (m).
export function destinationPoint([lng, lat], bearing, distance) {
  const δ = distance / EARTH_RADIUS
  const θ = (bearing * Math.PI) / 180
  const φ1 = (lat * Math.PI) / 180
  const λ1 = (lng * Math.PI) / 180
  const φ2 = Math.asin(Math.sin(φ1) * Math.cos(δ) + Math.cos(φ1) * Math.sin(δ) * Math.cos(θ))
  const λ2 = λ1 + Math.atan2(Math.sin(θ) * Math.sin(δ) * Math.cos(φ1), Math.cos(δ) - Math.sin(φ1) * Math.sin(φ2))
  return [((((λ2 * 180) / Math.PI + 540) % 360) - 180), (φ2 * 180) / Math.PI]
}

const TRACK_SECONDS = 10 * 60
const TRACK_STEPS = 12 // enough points for the line to follow the Earth's curve

/**
 * Where an aircraft will be over the next 10 minutes if it keeps its heading and speed. Past the date
 * line, longitudes count on beyond 180°, so the line doesn't go the long way round the Earth.
 */
export function projectedTrack({ longitude, latitude, heading, speed }) {
  const total = speed * TRACK_SECONDS
  let before = longitude
  return Array.from({ length: TRACK_STEPS + 1 }, (_, i) => {
    const [lng, lat] = destinationPoint([longitude, latitude], heading, (total * i) / TRACK_STEPS)
    before = unwrap(lng, before)
    return [before, lat]
  })
}

export const PLANE_PATH =
  'M21.5 13.2 14 10.1V4.4c0-.9-.7-1.6-1.6-1.6s-1.6.7-1.6 1.6v5.7l-7.5 3.1v1.8l7.5-1.2v4.1l-2.1 1.4v1.3l3.7-.7 3.7.7v-1.3L14 17.9v-4.1l7.5 1.2v-1.8Z'
