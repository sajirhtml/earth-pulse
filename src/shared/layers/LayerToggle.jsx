import { statusName } from './status'

export default function LayerToggle({ layers, active, statuses, onToggle }) {
  return (
    <div className="layer-toggle" role="group" aria-label="Map layers">
      {layers.map((layer) => {
        const status = statuses[layer.id] // there is none while the layer is off
        const feed = statusName(status)
        return (
          <button
            key={layer.id}
            type="button"
            className="layer-button"
            aria-pressed={active.includes(layer.id)}
            aria-label={feed ? `${layer.label}, ${feed}` : layer.label}
            title={layer.description}
            onClick={() => onToggle(layer.id)}
          >
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d={layer.iconPath} fillRule="evenodd" />
            </svg>
            {layer.label}
            {/* A new key makes it a new dot, so it beats once for every update */}
            {feed && <span key={status.updatedAt} className={`layer-dot is-${status.state}`} aria-hidden="true" />}
          </button>
        )
      })}
    </div>
  )
}
