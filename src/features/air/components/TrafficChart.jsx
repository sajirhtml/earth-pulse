import { useState } from 'react'
import { ALTITUDE_BANDS } from '../aircraft'
import { formatClock, timeRange } from '../time'
import { axisMax } from '../traffic'

const WIDTH = 320
const HEIGHT = 150
const LEFT = 30 // room for the numbers up the side
const TOP = 8
const PLOT_WIDTH = WIDTH - LEFT
const PLOT_HEIGHT = HEIGHT - TOP - 18 // 18 for the times underneath
const BASELINE = TOP + PLOT_HEIGHT

// A block of a bar. The top block of each bar has rounded corners.
function blockPath(x, y, width, height, rounded) {
  const r = rounded ? Math.min(4, width / 2, height) : 0
  return `M${x} ${y + height}V${y + r}Q${x} ${y} ${x + r} ${y}H${x + width - r}Q${x + width} ${y} ${x + width} ${y + r}V${y + height}Z`
}

// Low altitude at the bottom, high at the top, with a thin gap between blocks.
function Bar({ bar, x, width, max }) {
  const present = ALTITUDE_BANDS.filter((band) => bar[band.id] > 0)
  let bottom = BASELINE
  return present.map((band, index) => {
    const height = (bar[band.id] / max) * PLOT_HEIGHT
    const drawn = Math.max(1, height - (index ? 2 : 0))
    bottom -= height
    return (
      <path
        key={band.id}
        className={`traffic-${band.id}`}
        d={blockPath(x, bottom, width, drawn, index === present.length - 1)}
      />
    )
  })
}

// Under some bars: the time every six hours, or the day for the week view.
function timeLabel(bar, week) {
  const start = new Date(bar.start)
  if (week) return start.getHours() === 0 ? start.toLocaleDateString('en-GB', { weekday: 'short' }) : ''
  return start.getHours() % 6 === 0 ? formatClock(bar.start) : ''
}

const when = (bar, now) => timeRange(bar.start, bar.end, now)

/** Planes in the air over time, each bar split by altitude. `bars` come from bucketTraffic. */
export default function TrafficChart({ bars, week, now }) {
  const [active, setActive] = useState(null)
  const max = axisMax(Math.max(...bars.map((bar) => bar.total)))
  const slot = PLOT_WIDTH / bars.length
  const barWidth = Math.min(24, slot - 2)
  const shown = active == null ? null : bars[active]
  const lastCounted = bars.findLastIndex((bar) => bar.samples)

  const onKeyDown = (event) => {
    const step = { ArrowLeft: -1, ArrowRight: 1 }[event.key]
    if (event.key === 'Escape') setActive(null)
    if (!step) return
    event.preventDefault()
    setActive((current) => Math.min(bars.length - 1, Math.max(0, (current ?? lastCounted) + step)))
  }

  // Where the pop-up sits, as a share of the width, so it never hangs off either side.
  const tipAt = shown ? ((LEFT + slot * (active + 0.5)) / WIDTH) * 100 : 0

  return (
    <figure className="traffic-chart">
      <div className="traffic-plot">
        <svg
          viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
          role="group"
          aria-label="Planes in the air over time. Use the left and right arrow keys to read each bar."
          tabIndex={0}
          // Tabbing in starts at the newest bar. A click also focuses, but has chosen its own.
          onFocus={(event) => {
            if (event.currentTarget.matches(':focus-visible') && lastCounted >= 0) setActive(lastCounted)
          }}
          onBlur={() => setActive(null)}
          onKeyDown={onKeyDown}
          // Lifting a finger counts as "leaving", so after a tap the pop-up stays until you tap elsewhere.
          onPointerLeave={(event) => {
            if (event.pointerType !== 'touch') setActive(null)
          }}
        >
          {[max, max / 2, 0].map((value) => {
            const y = BASELINE - (value / max) * PLOT_HEIGHT
            return (
              <g key={value}>
                <line className="traffic-grid" x1={LEFT} x2={WIDTH} y1={y} y2={y} />
                <text className="traffic-axis" x={LEFT - 6} y={y + 3} textAnchor="end">{value}</text>
              </g>
            )
          })}
          {bars.map((bar, index) => {
            const x = LEFT + slot * index
            const label = timeLabel(bar, week)
            const nearEnd = x + slot / 2 > WIDTH - 16
            return (
              <g key={bar.start}>
                {active === index && (
                  <rect className="traffic-highlight" x={x} y={TOP} width={slot} height={PLOT_HEIGHT} />
                )}
                <g className="traffic-bar" style={{ animationDelay: `${index * 15}ms` }}>
                  <Bar bar={bar} x={x + (slot - barWidth) / 2} width={barWidth} max={max} />
                </g>
                {label && (
                  <text
                    className="traffic-axis"
                    x={nearEnd ? WIDTH : x + slot / 2}
                    y={HEIGHT - 4}
                    textAnchor={nearEnd ? 'end' : 'middle'}
                  >
                    {label}
                  </text>
                )}
                {/* The whole column responds, so short bars are as easy to point at as tall ones */}
                <rect
                  className="traffic-hit"
                  x={x}
                  y={TOP}
                  width={slot}
                  height={PLOT_HEIGHT}
                  onPointerEnter={() => setActive(index)}
                  onPointerDown={() => setActive(index)}
                />
              </g>
            )
          })}
        </svg>
        {shown && (
          <div className="traffic-tip" role="status" style={{ left: `${tipAt}%`, transform: `translateX(-${tipAt}%)` }}>
            <p>{when(shown, now)}</p>
            {shown.samples ? (
              <>
                <strong>{shown.total} in the air</strong>
                <ul>
                  {[...ALTITUDE_BANDS].reverse().map((band) => (
                    <li key={band.id}>
                      <i className={`traffic-${band.id}`} />
                      <b>{shown[band.id]}</b> {band.label.toLowerCase()}
                    </li>
                  ))}
                </ul>
              </>
            ) : (
              <strong>Not counted</strong>
            )}
          </div>
        )}
      </div>

      <ul className="traffic-legend">
        {ALTITUDE_BANDS.map((band) => (
          <li key={band.id}><i className={`traffic-${band.id}`} />{band.label}</li>
        ))}
      </ul>

      <details className="traffic-table">
        <summary>Show as table</summary>
        <div>
          <table>
            <thead>
              <tr>
                <th scope="col">Time</th>
                {ALTITUDE_BANDS.map((band) => <th key={band.id} scope="col">{band.label}</th>)}
                <th scope="col">Total</th>
              </tr>
            </thead>
            <tbody>
              {bars.filter((bar) => bar.samples).reverse().map((bar) => (
                <tr key={bar.start}>
                  <th scope="row">{when(bar, now)}</th>
                  {ALTITUDE_BANDS.map((band) => <td key={band.id}>{bar[band.id]}</td>)}
                  <td>{bar.total}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </figure>
  )
}
