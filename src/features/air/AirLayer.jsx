import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { flyTo, useMap, useViewport } from '../../shared/map/mapContext'
import { useReportStatus, useSelection } from '../../shared/layers/layerContext'
import Hud from '../../shared/layers/Hud'
import AircraftMap from './AircraftMap'
import TelemetryHud from './components/TelemetryHud'
import AlertCard from './components/AlertCard'
import GaugeCard from './components/GaugeCard'
import AircraftDetails from './components/AircraftDetails'
import FlightSearch from './components/FlightSearch'
import FollowCard from './components/FollowCard'
import FollowBanner from './components/FollowBanner'
import WatchlistCard from './components/WatchlistCard'
import WatchDialog from './components/WatchDialog'
import FlightReplay from './components/FlightReplay'
import TrafficCard from './components/TrafficCard'
import NotificationsCard from './components/NotificationsCard'
import NotificationPopup from './components/NotificationPopup'
import useFollow from './useFollow'
import useNotifications from './useNotifications'
import useWatchlist from './useWatchlist'
import { popupFor } from './notifications'
import { addMissing, entryTitle } from './watchlist'
import {
  DEMO_AIRCRAFT,
  deriveAlert,
  fetchAircraft,
  nearestAircraft,
  queryCovers,
  savedPositionsMessage,
  viewQuery,
} from './aircraft'
import './air.css'

const REFRESH_MS = 15000
const MIN_GAP_MS = 2000

/**
 * The Air layer: live aircraft from the adsb.fi / adsb.lol ADS-B feeds.
 * Mounted only while the Air toggle is on. Whatever it returns goes in the side panel.
 */
export default function AirLayer() {
  const map = useMap()
  const viewport = useViewport()
  const { selectedId, isFree, select } = useSelection()
  const [feed, setFeed] = useState({
    viewport: null,
    aircraft: DEMO_AIRCRAFT,
    source: null,
    state: 'demo',
    updatedAt: null,
    message: '',
  })
  const { aircraft } = feed
  const { followed, follow, stopFollowing } = useFollow(map, selectedId, select)
  const isFollowing = followed != null
  const watchlist = useWatchlist()
  const notifications = useNotifications()
  const popup = popupFor(notifications.list, notifications.at)
  // The aircraft being saved or edited in the pop-up: { entry } or { aircraft }, else null.
  const [editing, setEditing] = useState(null)
  // The saved aircraft whose history is open. Found by id, so deleting it or logging out closes it.
  const [replayId, setReplayId] = useState(null)
  const replaying = watchlist.entries.find((entry) => entry.id === replayId) ?? null

  // Latest values for use inside async callbacks.
  const latest = useRef({ selectedId, isFree, aircraft, isFollowing, watched: watchlist.aircraft })
  useEffect(() => {
    latest.current = { selectedId, isFree, aircraft, isFollowing, watched: watchlist.aircraft }
  })

  // Auto-select when nothing is selected, or when our selected aircraft has left the view.
  // Never while following: the followed aircraft stays selected wherever it is.
  const reconcileSelection = useCallback(
    (list, center) => {
      const { selectedId: current, isFree: free, isFollowing: following, watched } = latest.current
      if (following) return
      // Saved aircraft are on the map wherever they are, so they don't count as gone.
      const missing = current && ![...list, ...watched].some((item) => item.icao24 === current)
      if (free || missing) select(nearestAircraft(list, [center.lng, center.lat])?.icao24 ?? null)
    },
    [select],
  )

  useEffect(() => {
    if (latest.current.isFree) select(DEMO_AIRCRAFT[0].icao24)
  }, [select])

  // The last successful query and when it answered, and when the last request started.
  const lastAnswer = useRef(null)
  const lastRequestAt = useRef(0)

  // Fetch for the current view, then refresh every REFRESH_MS while the tab is visible.
  // A view the last answer already covers reuses it until it goes stale. Requests are at
  // least MIN_GAP_MS apart. Changing the view again cancels the pending or running request.
  useEffect(() => {
    if (!viewport) return
    const query = viewQuery(viewport)
    let active = true
    let controller = null
    let timer = null

    const schedule = (delay) => {
      if (active) timer = setTimeout(request, delay)
    }

    function request() {
      if (document.hidden) return schedule(REFRESH_MS)
      lastRequestAt.current = Date.now()
      controller = new AbortController()
      fetchAircraft(query, controller.signal)
        .then(({ aircraft: list, source, stale, fetchedAt }) => {
          if (!active) return
          if (stale) {
            // The feeds are down and the server sent the positions it saved last: real
            // aircraft, but old. Shown as not live, and not reused, so the next refresh tries again.
            setFeed({ viewport, aircraft: list, source, state: 'demo', updatedAt: fetchedAt, message: savedPositionsMessage(fetchedAt) })
            reconcileSelection(list, viewport.center)
            schedule(REFRESH_MS)
            return
          }
          lastAnswer.current = { query, at: Date.now() }
          setFeed({ viewport, aircraft: list, source, state: 'live', updatedAt: new Date(), message: '' })
          reconcileSelection(list, viewport.center)
          schedule(REFRESH_MS)
        })
        .catch((error) => {
          if (!active || error.name === 'AbortError') return
          setFeed((previous) => ({
            ...previous,
            viewport,
            state: 'demo',
            message: 'Live air feed unavailable, showing demo traffic',
          }))
          reconcileSelection(latest.current.aircraft, viewport.center)
          schedule(REFRESH_MS)
        })
    }

    const previous = lastAnswer.current
    const age = previous ? Date.now() - previous.at : Infinity
    // Following nudges the map every few seconds, so a view that has only shifted a
    // little counts as covered then. Otherwise each nudge would refetch the area.
    const needed = latest.current.isFollowing ? { ...query, radiusNm: query.radiusNm * 0.85 } : query
    if (age < REFRESH_MS && queryCovers(previous.query, needed)) {
      // Deferred so the state update happens outside the effect body.
      timer = setTimeout(() => {
        setFeed((current) => ({ ...current, viewport }))
        reconcileSelection(latest.current.aircraft, viewport.center)
        schedule(REFRESH_MS - age)
      }, 0)
    } else {
      schedule(Math.max(0, MIN_GAP_MS - (Date.now() - lastRequestAt.current)))
    }

    return () => {
      active = false
      clearTimeout(timer)
      controller?.abort()
    }
  }, [viewport, reconcileSelection])

  const isLoading = viewport != null && feed.viewport !== viewport
  useReportStatus({ state: isLoading ? 'loading' : feed.state, updatedAt: feed.updatedAt, message: feed.message })

  // The followed aircraft is updated more often than the area, and may be outside it.
  const nearby = useMemo(
    () =>
      followed
        ? [followed.aircraft, ...aircraft.filter((item) => item.icao24 !== followed.icao24)]
        : aircraft,
    [aircraft, followed],
  )
  // On the map: what's nearby, plus saved aircraft anywhere in the world.
  const shown = useMemo(() => addMissing(nearby, watchlist.aircraft), [nearby, watchlist.aircraft])
  const selected = useMemo(() => shown.find((item) => item.icao24 === selectedId) ?? null, [shown, selectedId])
  const alert = useMemo(() => deriveAlert(nearby, selected), [nearby, selected])
  // During a replay the screen is about the past, so the selected live aircraft loses
  // its label and readout. Otherwise their numbers look like part of the replay.
  const highlighted = replaying ? null : selected

  const showOnGlobe = (target) => {
    select(target.icao24)
    flyTo(map, [target.longitude, target.latitude])
  }

  const openHistory = (entry) => {
    stopFollowing() // the map is about to frame the old flight instead
    setReplayId(entry.id)
    // On phones the globe is above the panel, so bring it into view.
    if (window.matchMedia('(max-width: 900px)').matches) window.scrollTo({ top: 0 })
  }

  const followFromSearch = (target) => {
    setReplayId(null)
    follow(target)
  }

  // Pressing a notification: it's been seen, and if the aircraft is still broadcasting, go to it.
  const whereIs = (notification) => shown.find((item) => item.icao24 === notification.icao24)
  const openNotification = (notification) => {
    notifications.markRead([notification.id])
    const target = whereIs(notification)
    if (!target) return
    setReplayId(null)
    showOnGlobe(target)
    if (window.matchMedia('(max-width: 900px)').matches) window.scrollTo({ top: 0 })
  }

  // Saving is only offered when logged in.
  const savedEntry = (icao24) => watchlist.entries.find((entry) => entry.icao24 === icao24)
  const openWatch = watchlist.loggedIn
    ? (target) => {
        const entry = savedEntry(target.icao24)
        setEditing(entry ? { entry } : { aircraft: target })
      }
    : undefined

  const saveWatch = (fields) => {
    if (editing.entry) return watchlist.update(editing.entry.id, fields)
    const { icao24, callsign, registration } = editing.aircraft
    return watchlist.add({
      icao24,
      callsign: callsign === 'Unknown callsign' ? '' : callsign,
      registration,
      ...fields,
    })
  }

  return (
    <>
      <AircraftMap
        aircraft={shown}
        selected={highlighted}
        trail={followed?.trail}
        watchedIds={watchlist.watchedIds}
        onSelect={select}
      />
      {editing && watchlist.loggedIn && (
        <WatchDialog
          heading={editing.entry ? 'Edit watchlist entry' : 'Save to watchlist'}
          subject={editing.entry ? entryTitle(editing.entry) : editing.aircraft.callsign}
          values={editing.entry ?? { nickname: '', notes: '', tags: [] }}
          onSave={saveWatch}
          onClose={() => setEditing(null)}
        />
      )}
      {highlighted && (
        <Hud>
          <TelemetryHud aircraft={highlighted} />
        </Hud>
      )}
      {followed && <FollowBanner callsign={followed.aircraft.callsign} onStop={stopFollowing} />}
      {popup && (
        <NotificationPopup
          notification={popup}
          lower={isFollowing}
          onShow={whereIs(popup) ? () => openNotification(popup) : undefined}
          onDismiss={() => notifications.markRead([popup.id])}
        />
      )}
      <FlightSearch aircraft={aircraft} onPick={followFromSearch}>
        {replaying ? (
          <FlightReplay key={replaying.id} entry={replaying} onClose={() => setReplayId(null)} />
        ) : (
          <>
            {followed && (
              <FollowCard
                followed={followed}
                onStop={stopFollowing}
                saved={watchlist.watchedIds.has(followed.icao24)}
                onWatch={openWatch}
              />
            )}
            <AlertCard alert={alert} count={aircraft.length} onShow={showOnGlobe} />
            <GaugeCard aircraft={aircraft} />
            {!followed && (
              <AircraftDetails
                aircraft={selected}
                source={feed.source}
                live={feed.state === 'live'}
                onFollow={follow}
                saved={watchlist.watchedIds.has(selected?.icao24)}
                onWatch={openWatch}
              />
            )}
            {notifications.loggedIn && (
              <NotificationsCard notifications={notifications} onOpen={openNotification} />
            )}
            <WatchlistCard
              watchlist={watchlist}
              onShow={showOnGlobe}
              onHistory={openHistory}
              onEdit={(entry) => setEditing({ entry })}
            />
            <TrafficCard viewport={viewport} />
          </>
        )}
      </FlightSearch>
    </>
  )
}
