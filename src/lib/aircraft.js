export const INITIAL_CENTER = [90.4125, 23.8103] // [lng, lat], Dhaka
export const INITIAL_ZOOM = 2.7

export const DEMO_AIRCRAFT = [
  {
    icao24: 'A1B2C3',
    callsign: 'BBC412',
    originCountry: 'Bangladesh',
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
    originCountry: 'United Arab Emirates',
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
    originCountry: 'Qatar',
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
    originCountry: 'Thailand',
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

export function formatSpeed(speed) {
  return speed == null ? '—' : `${Math.round(speed * 3.6).toLocaleString()} km/h`
}

export function formatVerticalRate(rate) {
  if (rate == null) return '—'
  if (Math.abs(rate) < 0.5) return 'Level'
  const metresPerMinute = Math.round(rate * 60)
  return `${metresPerMinute > 0 ? '+' : ''}${metresPerMinute.toLocaleString()} m/min`
}

export function formatCoord(value, axis) {
  if (value == null) return { number: '—', hemisphere: '' }
  const hemisphere = axis === 'lat' ? (value >= 0 ? 'N' : 'S') : value >= 0 ? 'E' : 'W'
  return { number: `${Math.abs(value).toFixed(2)}°`, hemisphere }
}

// OpenSky state vector order:
// 0 icao24, 1 callsign, 2 origin_country, 3 time_position, 4 last_contact,
// 5 longitude, 6 latitude, 7 baro_altitude, 8 on_ground, 9 velocity,
// 10 true_track, 11 vertical_rate, 12 sensors, 13 geo_altitude, 14 squawk
export function toAircraft(state) {
  const [
    icao24,
    rawCallsign,
    originCountry,
    ,
    lastContact,
    longitude,
    latitude,
    baroAltitude,
    onGround,
    velocity,
    heading,
    verticalRate,
    ,
    geoAltitude,
    squawk,
  ] = state

  if (longitude == null || latitude == null) return null

  return {
    icao24: icao24?.toUpperCase() ?? 'UNKNOWN',
    callsign: rawCallsign?.trim() || 'Unknown callsign',
    originCountry: originCountry || 'Unknown origin',
    longitude,
    latitude,
    altitude: geoAltitude ?? baroAltitude,
    speed: velocity,
    heading: heading ?? 0,
    verticalRate,
    squawk: squawk || '—',
    onGround: Boolean(onGround),
    lastContact: lastContact ? new Date(lastContact * 1000) : null,
  }
}

const clamp = (value, min, max) => Math.min(max, Math.max(min, value))

// A zoomed-out globe can report bounds past ±180° longitude.
export function clampBounds(bounds) {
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

export async function fetchAircraft(bounds, signal) {
  const { south, west, north, east } = clampBounds(bounds)
  const params = new URLSearchParams({
    lamin: south.toFixed(3),
    lomin: west.toFixed(3),
    lamax: north.toFixed(3),
    lomax: east.toFixed(3),
  })
  const response = await fetch(`/api/aircraft?${params}`, { signal })
  if (!response.ok) throw new Error(`Aircraft feed returned ${response.status}`)
  const payload = await response.json()
  return (payload.states ?? []).map(toAircraft).filter(Boolean)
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

function describeClimb(rate) {
  if (rate == null || Math.abs(rate) < 0.5) return 'holding level'
  return `${rate > 0 ? 'climbing' : 'descending'} ${Math.abs(Math.round(rate * 60)).toLocaleString()} m/min`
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
      hint: `Last reported moving at ${formatSpeed(selected.speed)}.`,
      target: selected,
    }
  }

  return {
    level: 'nominal',
    label: 'Nominal',
    title: `${selected.callsign} is cruising at ${formatAltitude(selected.altitude)}`,
    hint: `Heading ${Math.round(selected.heading)}° at ${formatSpeed(selected.speed)}, ${describeClimb(selected.verticalRate)}.`,
    target: selected,
  }
}

// Great-circle destination from a start point, bearing (deg) and distance (m).
export function destinationPoint([lng, lat], bearing, distance) {
  const R = 6371000
  const δ = distance / R
  const θ = (bearing * Math.PI) / 180
  const φ1 = (lat * Math.PI) / 180
  const λ1 = (lng * Math.PI) / 180
  const φ2 = Math.asin(Math.sin(φ1) * Math.cos(δ) + Math.cos(φ1) * Math.sin(δ) * Math.cos(θ))
  const λ2 = λ1 + Math.atan2(Math.sin(θ) * Math.sin(δ) * Math.cos(φ1), Math.cos(δ) - Math.sin(φ1) * Math.sin(φ2))
  return [((((λ2 * 180) / Math.PI + 540) % 360) - 180), (φ2 * 180) / Math.PI]
}

export function projectedTrack(aircraft, minutes = 10, steps = 12) {
  const speed = aircraft.speed ?? 0
  const start = [aircraft.longitude, aircraft.latitude]
  const total = speed * minutes * 60
  return Array.from({ length: steps + 1 }, (_, i) => destinationPoint(start, aircraft.heading ?? 0, (total * i) / steps))
}

export const PLANE_PATH =
  'M21.5 13.2 14 10.1V4.4c0-.9-.7-1.6-1.6-1.6s-1.6.7-1.6 1.6v5.7l-7.5 3.1v1.8l7.5-1.2v4.1l-2.1 1.4v1.3l3.7-.7 3.7.7v-1.3L14 17.9v-4.1l7.5 1.2v-1.8Z'
