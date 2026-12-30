const HOUR_MS = 60 * 60 * 1000
export const WATER_TYPES = [
  { id: 'cargo', label: 'Cargo' },
  { id: 'tanker', label: 'Tanker' },
  { id: 'passenger', label: 'Passenger' },
  { id: 'fishing', label: 'Fishing' },
  { id: 'other', label: 'Other' },
  { id: 'unknown', label: 'Unknown' },
]

export function bucketWaterTraffic(samples, hours, now = Date.now()) {
  const hoursPerBar = hours > 24 ? 6 : 1
  const barMs = hoursPerBar * HOUR_MS
  const current = new Date(now)
  current.setHours(current.getHours() - (current.getHours() % hoursPerBar), 0, 0, 0)
  const count = hours / hoursPerBar
  const bars = Array.from({ length: count }, (_, index) => {
    const start = current.getTime() - (count - 1 - index) * barMs
    return {
      start,
      end: start + barMs,
      samples: 0,
      ...Object.fromEntries(WATER_TYPES.map(({ id }) => [id, 0])),
    }
  })

  for (const sample of samples) {
    const bar = bars[Math.floor((Date.parse(sample.at) - bars[0].start) / barMs)]
    if (!bar) continue
    bar.samples += 1
    for (const { id } of WATER_TYPES) bar[id] += sample[id] ?? 0
  }

  return bars.map((bar) => {
    const averaged = Object.fromEntries(WATER_TYPES.map(({ id }) => [
      id,
      bar.samples ? Math.round(bar[id] / bar.samples) : 0,
    ]))
    return { ...bar, ...averaged, total: WATER_TYPES.reduce((sum, { id }) => sum + averaged[id], 0) }
  })
}

const AXIS_STEPS = [4, 10, 20, 30, 40, 50, 60, 80, 100, 150, 200, 300, 400, 500, 600, 800, 1000]
export const waterAxisMax = (tallest) =>
  AXIS_STEPS.find((step) => step >= tallest) ?? Math.ceil(tallest / 1000) * 1000
