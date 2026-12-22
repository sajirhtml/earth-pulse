const SIZE = 132
const CENTER = SIZE / 2
const RADIUS = 50
const START = 135 // degrees, measured clockwise from 3 o'clock
const SWEEP = 270

function polar(angle, radius) {
  const rad = (angle * Math.PI) / 180
  return [CENTER + radius * Math.cos(rad), CENTER + radius * Math.sin(rad)]
}

function arc(fromAngle, toAngle, radius) {
  const [x1, y1] = polar(fromAngle, radius)
  const [x2, y2] = polar(toAngle, radius)
  const large = toAngle - fromAngle > 180 ? 1 : 0
  return `M ${x1} ${y1} A ${radius} ${radius} 0 ${large} 1 ${x2} ${y2}`
}

export default function GaugeCard({ aircraft }) {
  const total = aircraft.length
  const airborne = aircraft.filter((item) => !item.onGround).length
  const grounded = total - airborne
  const share = total ? airborne / total : 0
  const percent = Math.round(share * 100)
  const end = START + SWEEP * share
  const [markerX1, markerY1] = polar(end, RADIUS)
  const [markerX2, markerY2] = polar(end, RADIUS + 16)

  const ticks = Array.from({ length: 28 }, (_, i) => {
    const angle = START + (SWEEP * i) / 27
    const [x1, y1] = polar(angle, RADIUS + 9)
    const [x2, y2] = polar(angle, RADIUS + (i % 3 === 0 ? 14 : 12))
    return <line key={i} x1={x1} y1={y1} x2={x2} y2={y2} />
  })

  return (
    <article className="card">
      <h2 className="card-title">
        <svg viewBox="0 0 16 16" aria-hidden="true">
          <rect x="1.75" y="1.75" width="12.5" height="12.5" rx="3" fill="none" stroke="currentColor" strokeWidth="1.3" />
          <path d="m5 8.2 2 2 4-4.2" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
        Airborne in view
      </h2>
      <div className="gauge-body">
        <svg
          className="gauge"
          viewBox={`0 0 ${SIZE} ${SIZE}`}
          role="img"
          aria-label={`${percent}% of aircraft in view are airborne`}
        >
          <g className="gauge-ticks">{ticks}</g>
          <path className="gauge-track" d={arc(START, START + SWEEP, RADIUS)} />
          {share > 0 && <path className="gauge-value" d={arc(START, Math.max(end, START + 0.5), RADIUS)} />}
          <line className="gauge-marker" x1={markerX1} y1={markerY1} x2={markerX2} y2={markerY2} />
          <text x={CENTER} y={CENTER + 6} textAnchor="middle" className="gauge-number">
            {percent}
            <tspan className="gauge-unit" dx="2">%</tspan>
          </text>
        </svg>
        <dl className="gauge-stats">
          <div><dt>Airborne</dt><dd>{airborne.toLocaleString()}</dd></div>
          <div><dt>On ground</dt><dd>{grounded.toLocaleString()}</dd></div>
        </dl>
      </div>
    </article>
  )
}
