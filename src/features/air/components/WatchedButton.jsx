import { entryIdentity, entryTitle, watchStatus } from '../watchlist'

/** A saved aircraft and what it's doing now. Can only be pressed while it's broadcasting. */
export default function WatchedButton({ entry, aircraft, checked, hint, onPress, children }) {
  const status = watchStatus(aircraft, checked)
  const identity = entryIdentity(entry, aircraft)
  return (
    <button type="button" className="watch-show" disabled={!aircraft} title={aircraft ? hint : undefined} onClick={onPress}>
      <strong>{entryTitle(entry)}</strong>
      <span className="dot-tag" style={{ '--dot-color': status.color }}>{status.label}</span>
      {identity && <small>{identity}</small>}
      {children}
    </button>
  )
}
