// Turning traffic counts into the bars of a chart. No React or network here.

const HOUR_MS = 60 * 60 * 1000

/**
 * The bars for the last 24 hours (one per clock hour) or 7 days (one per six hours),
 * oldest first. Each is the average of the counts made in that time;
 * `samples` is how many there were, so 0 means nothing was counted.
 */
export function bucketTraffic(samples, hours, now = Date.now()) {
  const hoursPerBar = hours > 24 ? 6 : 1
  const barMs = hoursPerBar * HOUR_MS
  const current = new Date(now)
  current.setHours(current.getHours() - (current.getHours() % hoursPerBar), 0, 0, 0)

  const count = hours / hoursPerBar
  const bars = Array.from({ length: count }, (_, index) => {
    const start = current.getTime() - (count - 1 - index) * barMs
    return { start, end: start + barMs, samples: 0, low: 0, mid: 0, high: 0 }
  })

  for (const { at, low, mid, high } of samples) {
    const bar = bars[Math.floor((Date.parse(at) - bars[0].start) / barMs)]
    if (!bar) continue
    bar.samples += 1
    bar.low += low
    bar.mid += mid
    bar.high += high
  }

  return bars.map((bar) => {
    const average = (sum) => (bar.samples ? Math.round(sum / bar.samples) : 0)
    const [low, mid, high] = [bar.low, bar.mid, bar.high].map(average)
    return { ...bar, low, mid, high, total: low + mid + high }
  })
}

const AXIS_STEPS = [4, 10, 20, 30, 40, 50, 60, 80, 100, 150, 200, 300, 400, 500, 600, 800, 1000]

/** The number at the top of the chart. Always even, so the halfway line is a whole number. */
export function axisMax(tallest) {
  return AXIS_STEPS.find((step) => step >= tallest) ?? Math.ceil(tallest / 1000) * 1000
}

/** An area's radius, stored in nautical miles, as round kilometres. */
export const areaKm = (radiusNm) => Math.round((radiusNm * 1.852) / 10) * 10
