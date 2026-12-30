import { useCallback, useMemo, useState } from 'react'
import GlobeMap from './shared/map/GlobeMap'
import { MapContext, ViewportContext } from './shared/map/mapContext'
import {
  HudSlotContext,
  LayerIdContext,
  OpenRequestContext,
  SelectionContext,
  StatusContext,
} from './shared/layers/layerContext'
import LayerToggle from './shared/layers/LayerToggle'
import LayerErrorBoundary from './shared/layers/LayerErrorBoundary'
import { LAYERS } from './shared/layers/registry'
import AuthButton from './shared/auth/AuthButton'
import HomeButton from './shared/home/HomeButton'
import NotificationBell from './shared/notifications/NotificationBell'
import NotificationPopup from './shared/notifications/NotificationPopup'
import { useNotifications } from './shared/notifications/notificationsContext'
import { PAGES } from './shared/nav/pages'
import { go, usePath } from './shared/nav/path'
import useCursorLight from './shared/ui/useCursorLight'
import './App.css'

// The app always opens on the default layers; the choice isn't remembered between visits.
function defaultLayers() {
  const on = LAYERS.filter((layer) => layer.defaultOn).map((layer) => layer.id)
  if (new URLSearchParams(window.location.search).has('share') && !on.includes('land')) {
    return [...on, 'land']
  }
  return on
}

function formatUtc(time) {
  return `${new Date(time).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', timeZone: 'UTC' })} UTC`
}

const sameStatus = (a, b) =>
  a?.state === b?.state && a?.updatedAt === b?.updatedAt && a?.message === b?.message && a?.summary === b?.summary

function App() {
  const OpenPage = PAGES[usePath()] // undefined on the map itself
  const [map, setMap] = useState(null)
  const [viewport, setViewport] = useState(null)
  const [hasArrived, setHasArrived] = useState(false) // the opening has brought us close to Earth
  const [activeIds, setActiveIds] = useState(defaultLayers)
  const [selection, setSelection] = useState(null)
  const [openRequest, setOpenRequest] = useState(null) // { layer, target }: see useOpenRequest()
  const [statuses, setStatuses] = useState({})
  const [hudSlot, setHudSlot] = useState(null)
  const { markRead } = useNotifications()
  useCursorLight()

  const setStatus = useCallback((layerId, status) => {
    setStatuses((previous) => {
      if (sameStatus(previous[layerId], status)) return previous
      const next = { ...previous }
      if (status) next[layerId] = status
      else delete next[layerId]
      return next
    })
  }, [])

  const turnOn = (layerId) =>
    setActiveIds((current) =>
      LAYERS.filter((layer) => layer.id === layerId || current.includes(layer.id)).map((layer) => layer.id),
    )
  const turnOff = (layerId) => {
    setActiveIds((current) => current.filter((id) => id !== layerId))
    setSelection((current) => (current?.layer === layerId ? null : current))
    setOpenRequest((current) => (current?.layer === layerId ? null : current))
  }
  // Leaves the open page, if any. The layer gets the target through useOpenRequest().
  const showOnMap = (layerId, target) => {
    turnOn(layerId)
    setOpenRequest(target ? { layer: layerId, target } : null)
    go('/')
  }
  const pressLayer = (layerId) => {
    // On a page, a module's button means "show me this on the map", so it never turns it off.
    if (OpenPage) showOnMap(layerId)
    else if (activeIds.includes(layerId)) turnOff(layerId)
    else turnOn(layerId)
  }

  // Pressing a notification opens its module, which then shows the target, or one of our pages.
  const openNotification = ({ id, module, target }) => {
    markRead([id])
    if (module) showOnMap(module, target)
    else if (target) go(target)
  }

  const activeLayers = LAYERS.filter((layer) => activeIds.includes(layer.id))
  const selectionValue = useMemo(() => ({ selection, setSelection }), [selection])
  const openRequestValue = useMemo(() => ({ openRequest, setOpenRequest }), [openRequest])

  const activeStatuses = activeIds.map((id) => statuses[id]).filter(Boolean)
  const notices = activeStatuses.map((status) => status.message).filter(Boolean)
  const updatedTimes = activeStatuses.map((status) => status.updatedAt).filter(Boolean)
  const lastUpdated = updatedTimes.length ? Math.max(...updatedTimes) : null

  return (
    <main className="app-shell">
      <header className="topbar">
        <div className="brand">
          <svg className="brand-mark" viewBox="0 0 32 32" aria-hidden="true">
            <circle cx="16" cy="16" r="13" />
            <ellipse cx="16" cy="16" rx="13" ry="5" transform="rotate(-24 16 16)" />
            <circle cx="16" cy="16" r="2.5" className="brand-core" />
            {/* One pulse for every update: a new key makes it a new circle, which starts over */}
            <circle key={lastUpdated} cx="16" cy="16" r="13" className="brand-pulse" />
          </svg>
          <h1>Earth Pulse</h1>
        </div>
        <div className="topbar-middle">
          <HomeButton />
          <LayerToggle layers={LAYERS} active={activeIds} statuses={statuses} onToggle={pressLayer} />
        </div>
        <div className="topbar-right">
          <div className="feed-status">
            {notices.map((notice) => (
              <span key={notice} className="feed-warning" role="status" title={notice}><span>{notice}</span></span>
            ))}
            {!notices.length && lastUpdated && (
              <span className="feed-pill">
                Updated <span className="feed-time">{formatUtc(lastUpdated)}</span>
              </span>
            )}
          </div>
          <NotificationBell onOpen={openNotification} />
          <AuthButton />
        </div>
      </header>

      {/* The map keeps running under an open page, but can't be clicked or reached with Tab.
          "Stowed" hides everything on it except the globe. */}
      <div className={OpenPage || !hasArrived ? 'map-view is-stowed' : 'map-view'} inert={Boolean(OpenPage)}>
        <GlobeMap
          inOrbit={Boolean(OpenPage)}
          onReady={setMap}
          onArrive={() => setHasArrived(true)}
          onViewportChange={setViewport}
        />
        <NotificationPopup onOpen={openNotification} />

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
                  <OpenRequestContext.Provider value={openRequestValue}>
                    <StatusContext.Provider value={setStatus}>
                      <HudSlotContext.Provider value={hudSlot}>
                        {activeLayers.map((layer) => (
                          <LayerIdContext.Provider key={layer.id} value={layer.id}>
                            <section className="layer-section" aria-label={`${layer.label} layer`}>
                              <LayerErrorBoundary what={`${layer.label} layer`}>
                                <layer.Component />
                              </LayerErrorBoundary>
                            </section>
                          </LayerIdContext.Provider>
                        ))}
                      </HudSlotContext.Provider>
                    </StatusContext.Provider>
                  </OpenRequestContext.Provider>
                </SelectionContext.Provider>
              </ViewportContext.Provider>
            </MapContext.Provider>
          )}
        </aside>
      </div>

      <div className={OpenPage ? 'scrim is-shown' : 'scrim'} />
      {/* Only the home page uses these */}
      {OpenPage && (
        <OpenPage activeIds={activeIds} statuses={statuses} onShow={showOnMap} onOpenNotification={openNotification} />
      )}
    </main>
  )
}

export default App
