import { useCallback, useEffect, useMemo, useState } from 'react'
import GlobeMap from './shared/map/GlobeMap'
import { MapContext, ViewportContext } from './shared/map/mapContext'
import {
  HudSlotContext,
  LayerIdContext,
  SelectionContext,
  StatusContext,
} from './shared/layers/layerContext'
import LayerToggle from './shared/layers/LayerToggle'
import LayerErrorBoundary from './shared/layers/LayerErrorBoundary'
import { LAYERS } from './shared/layers/registry'
import AuthButton from './shared/auth/AuthButton'
import './App.css'

const STORAGE_KEY = 'earth-pulse:layers'

function loadActiveLayers() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY))
    if (Array.isArray(saved)) return LAYERS.filter((layer) => saved.includes(layer.id)).map((layer) => layer.id)
  } catch {
    // ignore unreadable saved state
  }
  return LAYERS.filter((layer) => layer.defaultOn).map((layer) => layer.id)
}

function formatUtc(time) {
  return `${new Date(time).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', timeZone: 'UTC' })} UTC`
}

const sameStatus = (a, b) => a?.state === b?.state && a?.updatedAt === b?.updatedAt && a?.message === b?.message

function App() {
  const [map, setMap] = useState(null)
  const [viewport, setViewport] = useState(null)
  const [activeIds, setActiveIds] = useState(loadActiveLayers)
  const [selection, setSelection] = useState(null)
  const [statuses, setStatuses] = useState({})
  const [hudSlot, setHudSlot] = useState(null)

  useEffect(() => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(activeIds))
  }, [activeIds])

  const setStatus = useCallback((layerId, status) => {
    setStatuses((previous) => {
      if (sameStatus(previous[layerId], status)) return previous
      const next = { ...previous }
      if (status) next[layerId] = status
      else delete next[layerId]
      return next
    })
  }, [])

  const toggleLayer = (layerId) => {
    const turningOff = activeIds.includes(layerId)
    setActiveIds((current) =>
      current.includes(layerId)
        ? current.filter((id) => id !== layerId)
        : LAYERS.filter((layer) => layer.id === layerId || current.includes(layer.id)).map((layer) => layer.id),
    )
    if (turningOff) setSelection((current) => (current?.layer === layerId ? null : current))
  }

  const activeLayers = LAYERS.filter((layer) => activeIds.includes(layer.id))
  const selectionValue = useMemo(() => ({ selection, setSelection }), [selection])

  const activeStatuses = activeIds.map((id) => statuses[id]).filter(Boolean)
  const notices = activeStatuses.map((status) => status.message).filter(Boolean)
  const updatedTimes = activeStatuses.map((status) => status.updatedAt).filter(Boolean)
  const lastUpdated = updatedTimes.length ? Math.max(...updatedTimes) : null

  return (
    <main className="app-shell">
      <GlobeMap onReady={setMap} onViewportChange={setViewport} />

      <header className="topbar">
        <div className="brand">
          <svg className="brand-mark" viewBox="0 0 32 32" aria-hidden="true">
            <circle cx="16" cy="16" r="13" />
            <ellipse cx="16" cy="16" rx="13" ry="5" transform="rotate(-24 16 16)" />
            <circle cx="16" cy="16" r="2.5" className="brand-core" />
          </svg>
          <h1>Earth Pulse</h1>
        </div>
        <LayerToggle layers={LAYERS} active={activeIds} statuses={statuses} onToggle={toggleLayer} />
        <div className="topbar-right">
          <div className="feed-status">
            {notices.map((notice) => (
              <span key={notice} className="feed-warning" role="status">{notice}</span>
            ))}
            {lastUpdated && (
              <span className="feed-pill">
                Updated <span className="feed-time">{formatUtc(lastUpdated)}</span>
              </span>
            )}
          </div>
          <AuthButton />
        </div>
      </header>

      <div className="hud" ref={setHudSlot} aria-live="polite" />

      <aside className="side-panel" aria-label="Layer details">
        {activeLayers.length === 0 && (
          <article className="card">
            <h2 className="card-title">No layers on</h2>
            <p className="card-note">Turn on Air, Water or Land at the top to see live data on the globe.</p>
          </article>
        )}
        {map && (
          <MapContext.Provider value={map}>
            <ViewportContext.Provider value={viewport}>
              <SelectionContext.Provider value={selectionValue}>
                <StatusContext.Provider value={setStatus}>
                  <HudSlotContext.Provider value={hudSlot}>
                    {activeLayers.map((layer) => (
                      <LayerIdContext.Provider key={layer.id} value={layer.id}>
                        <section className="layer-section" aria-label={`${layer.label} layer`}>
                          <LayerErrorBoundary label={layer.label}>
                            <layer.Component />
                          </LayerErrorBoundary>
                        </section>
                      </LayerIdContext.Provider>
                    ))}
                  </HudSlotContext.Provider>
                </StatusContext.Provider>
              </SelectionContext.Provider>
            </ViewportContext.Provider>
          </MapContext.Provider>
        )}
      </aside>
    </main>
  )
}

export default App
