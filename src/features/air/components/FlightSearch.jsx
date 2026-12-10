import { useEffect, useState } from 'react'
import { useMap } from '../../../shared/map/mapContext'
import { PLANE_PATH, formatAltitude, searchWorldwide } from '../aircraft'
import { addRecent, combineResults, matchAircraft, normalise } from '../search'

const RECENT_KEY = 'earth-pulse:air-recent'
const MAX_ROWS = 50
const TYPING_PAUSE_MS = 600 // one lookup when typing stops, not one per key

function loadRecent() {
  try {
    const saved = JSON.parse(localStorage.getItem(RECENT_KEY))
    if (Array.isArray(saved)) return saved
  } catch {
    // ignore unreadable saved state
  }
  return []
}

// Asks the server for a flight anywhere in the world. Only finds complete codes.
function useWorldwideSearch(text) {
  const wanted = text.replace(/\s/g, '').toUpperCase()
  const askable = /^[A-Z0-9-]{3,10}$/.test(wanted)
  const [answer, setAnswer] = useState({ wanted: null, aircraft: [], failed: false })

  useEffect(() => {
    if (!askable) return
    const controller = new AbortController()
    const timer = setTimeout(() => {
      searchWorldwide(wanted, controller.signal)
        .then(({ aircraft }) => setAnswer({ wanted, aircraft, failed: false }))
        .catch(() => {
          if (!controller.signal.aborted) setAnswer({ wanted, aircraft: [], failed: true })
        })
    }, TYPING_PAUSE_MS)
    return () => {
      clearTimeout(timer)
      controller.abort()
    }
  }, [wanted, askable])

  const answered = askable && answer.wanted === wanted
  return {
    aircraft: answered ? answer.aircraft : [],
    pending: askable && !answered,
    failed: answered && answer.failed,
  }
}

function Row({ item, detail, onClick }) {
  return (
    <li>
      <button type="button" className="search-row" onClick={onClick}>
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d={PLANE_PATH} /></svg>
        <span>
          <strong>{item.callsign}</strong>
          <small>{[item.registration, item.icao24].filter(Boolean).join(' · ')}</small>
        </span>
        {detail && <span className="search-row-detail">{detail}</span>}
      </button>
    </li>
  )
}

/**
 * The search box. While it's open its results replace `children` (the other Air cards).
 * `aircraft` is what's loaded around the view, searched as the user types;
 * `onPick(aircraft)` is called with the chosen one.
 */
export default function FlightSearch({ aircraft, onPick, children }) {
  const map = useMap()
  const [text, setText] = useState('')
  const [open, setOpen] = useState(false)
  const [recent, setRecent] = useState(loadRecent)
  const worldwide = useWorldwideSearch(open ? text : '')

  // Clicking the globe closes the search.
  useEffect(() => {
    if (!open) return
    const close = () => setOpen(false)
    map.on('click', close)
    return () => map.off('click', close)
  }, [map, open])

  const typed = normalise(text).length >= 2
  const results = typed ? combineResults(worldwide.aircraft, matchAircraft(aircraft, text)) : []

  const pick = (item) => {
    const next = addRecent(recent, item)
    setRecent(next)
    localStorage.setItem(RECENT_KEY, JSON.stringify(next))
    setText(item.callsign)
    setOpen(false)
    onPick(item)
  }

  const clear = () => {
    setText('')
    setOpen(false)
  }

  return (
    <>
      <form
        className="flight-search glass"
        role="search"
        onSubmit={(event) => {
          event.preventDefault()
          if (open && results.length) pick(results[0])
        }}
      >
        <svg viewBox="0 0 16 16" aria-hidden="true">
          <circle cx="7" cy="7" r="5" />
          <path d="m11 11 3.5 3.5" />
        </svg>
        <input
          type="search"
          aria-label="Search flights"
          placeholder="Search callsign, ICAO or registration"
          autoComplete="off"
          spellCheck="false"
          maxLength={12}
          value={text}
          onFocus={() => setOpen(true)}
          onClick={() => setOpen(true)}
          onChange={(event) => {
            setText(event.target.value)
            setOpen(true)
          }}
          onKeyDown={(event) => event.key === 'Escape' && setOpen(false)}
        />
        {(open || text) && (
          <button type="button" className="flight-search-clear" aria-label="Clear and close search" onClick={clear}>
            ✕
          </button>
        )}
      </form>

      {!open && children}

      {open && !typed && (
        <article className="card">
          <h2 className="card-title">Search by</h2>
          <div className="chip-row search-kinds">
            <span className="chip">Callsign</span>
            <span className="chip">ICAO address</span>
            <span className="chip">Registration</span>
          </div>
          <p className="card-note">
            Part of a code finds flights around the area on screen. The whole code finds a flight anywhere.
          </p>
          {recent.length > 0 && (
            <>
              <p className="card-note">Recent searches</p>
              <ul className="search-list">
                {recent.map((item) => (
                  <Row key={item.icao24} item={item} onClick={() => setText(item.icao24)} />
                ))}
              </ul>
            </>
          )}
        </article>
      )}

      {open && typed && results.length > 0 && (
        <article className="card">
          <h2 className="card-title" role="status">
            {results.length === 1 ? '1 flight matches' : `${results.length} flights match`} “{text.trim()}”
          </h2>
          <p className="card-note">
            {worldwide.pending && 'Searching worldwide…'}
            {worldwide.failed && 'Worldwide search is not available right now, so this only covers the area on screen.'}
            {!worldwide.pending && !worldwide.failed && 'Select a flight to follow it'}
          </p>
          <ul className="search-list">
            {results.slice(0, MAX_ROWS).map((item) => (
              <Row key={item.icao24} item={item} detail={formatAltitude(item.altitude)} onClick={() => pick(item)} />
            ))}
          </ul>
        </article>
      )}

      {open && typed && results.length === 0 && (
        <article className="card">
          <h2 className="card-title" role="status">
            {worldwide.pending ? 'Searching…' : `No flight matches “${text.trim()}”`}
          </h2>
          {!worldwide.pending && (
            <>
              <p className="card-note">
                {worldwide.failed
                  ? 'Worldwide search is not available right now, and nothing around this area matches.'
                  : 'Check the callsign, ICAO address or registration (with its hyphen, like A6-EFW). Only aircraft that are broadcasting right now can be found.'}
              </p>
              <button type="button" className="ghost-button" onClick={clear}>Clear search</button>
            </>
          )}
        </article>
      )}
    </>
  )
}
