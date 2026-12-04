const STATUS_TEXT = {
  live: 'live data',
  demo: 'demo data',
  loading: 'refreshing',
  error: 'feed error',
}

export default function LayerToggle({ layers, active, statuses, onToggle }) {
  return (
    <div className="layer-toggle" role="group" aria-label="Map layers">
      {layers.map((layer) => {
        const isOn = active.includes(layer.id)
        const state = isOn ? statuses[layer.id]?.state : null
        const label = `${layer.label}${state && STATUS_TEXT[state] ? `, ${STATUS_TEXT[state]}` : ''}`
        return (
          <button
            key={layer.id}
            type="button"
            className="layer-button"
            aria-pressed={isOn}
            aria-label={label}
            title={layer.description}
            onClick={() => onToggle(layer.id)}
          >
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d={layer.iconPath} fillRule="evenodd" />
            </svg>
            {layer.label}
            {state && STATUS_TEXT[state] && <span className={`layer-dot is-${state}`} aria-hidden="true" />}
          </button>
        )
      })}
    </div>
  )
}
