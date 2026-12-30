import { WATER_TYPES, waterAxisMax } from './waterTraffic'

const WIDTH = 320
const HEIGHT = 150
const LEFT = 30
const TOP = 8
const PLOT_WIDTH = WIDTH - LEFT
const PLOT_HEIGHT = HEIGHT - TOP - 18
const BASELINE = TOP + PLOT_HEIGHT

function labelFor(bar, week) {
  const start = new Date(bar.start)
  if (week) return start.getHours() === 0 ? start.toLocaleDateString('en-GB', { weekday: 'short' }) : ''
  return start.getHours() % 6 === 0 ? start.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : ''
}

function timeRange(bar) {
  return `${new Date(bar.start).toLocaleString()} – ${new Date(bar.end).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`
}

export default function WaterTrafficChart({ bars, week }) {
  const max = waterAxisMax(Math.max(0, ...bars.map((bar) => bar.total)))
  const slot = PLOT_WIDTH / bars.length
  const barWidth = Math.max(1, Math.min(20, slot - 2))

  return (
    <figure className="water-traffic-chart">
      <svg viewBox={`0 0 ${WIDTH} ${HEIGHT}`} role="img" aria-label="Average vessel counts by type over time">
        {[max, max / 2, 0].map((value) => {
          const y = BASELINE - (value / max) * PLOT_HEIGHT
          return (
            <g key={value}>
              <line className="water-chart-grid" x1={LEFT} x2={WIDTH} y1={y} y2={y} />
              <text className="water-chart-axis" x={LEFT - 6} y={y + 3} textAnchor="end">{value}</text>
            </g>
          )
        })}
        {bars.map((bar, index) => {
          const x = LEFT + slot * index + (slot - barWidth) / 2
          let bottom = BASELINE
          const blocks = WATER_TYPES.filter(({ id }) => bar[id] > 0).map(({ id }) => {
            const height = Math.max(1, (bar[id] / max) * PLOT_HEIGHT)
            bottom -= height
            return <rect key={id} className={`water-count-${id}`} x={x} y={bottom} width={barWidth} height={height} />
          })
          const label = labelFor(bar, week)
          return (
            <g key={bar.start}>
              <title>{`${timeRange(bar)}: ${bar.samples ? bar.total : 'not sampled'} vessels`}</title>
              {blocks}
              {label && (
                <text className="water-chart-axis" x={x + barWidth / 2} y={HEIGHT - 4} textAnchor="middle">{label}</text>
              )}
            </g>
          )
        })}
      </svg>
      <ul className="water-chart-legend">
        {WATER_TYPES.map(({ id, label }) => <li key={id}><i className={`water-count-${id}`} />{label}</li>)}
      </ul>
      <details className="water-chart-table">
        <summary>Show sampled counts</summary>
        <div>
          <table>
            <thead>
              <tr><th scope="col">Time</th>{WATER_TYPES.map(({ id, label }) => <th key={id} scope="col">{label}</th>)}</tr>
            </thead>
            <tbody>
              {bars.filter((bar) => bar.samples).reverse().map((bar) => (
                <tr key={bar.start}>
                  <th scope="row">{timeRange(bar)}</th>
                  {WATER_TYPES.map(({ id }) => <td key={id}>{bar[id]}</td>)}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </figure>
  )
}
