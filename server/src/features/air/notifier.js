// Tells people when an aircraft on their watchlist becomes active: starts broadcasting
// after being silent. Fed by the recorder's once-a-minute check (recorder.js).
import { prisma } from '../../db.js'
import { notify } from '../../shared/notifications.js'

const QUIET_MS = 20 * 60 * 1000 // shorter gaps are usually just a weak signal
const LOST_TRACK_MS = 5 * 60 * 1000 // not checked for this long: we can't say what changed

// Per aircraft: when we last checked, and since when it has been quiet (the last time
// it was heard, or when we started looking if it hasn't been).
const memory = new Map()

/**
 * Notes whether an aircraft is broadcasting at `now`, and returns true if it has just
 * become active. Silence only counts while we were looking, so after the server starts
 * (or couldn't look for a while) it takes 20 minutes before anything can be news.
 */
export function becameActive(icao24, broadcasting, now) {
  const before = memory.get(icao24)
  const wasWatching = before != null && now - before.checkedAt <= LOST_TRACK_MS
  const quietSince = wasWatching ? before.quietSince : now
  memory.set(icao24, { checkedAt: now, quietSince: broadcasting ? now : quietSince })
  return wasWatching && broadcasting && now - quietSince >= QUIET_MS
}

/** Notifies the owner of a watchlist entry that its aircraft is active. Pressing it follows the aircraft. */
export const notifyActive = (entry, onGround) =>
  notify([entry.userId], {
    module: 'air',
    target: entry.icao24,
    title: `${entry.nickname || entry.callsign || entry.registration || entry.icao24} is active`,
    body: onGround ? 'On the ground' : 'In the air',
  })

/**
 * `asked` is the addresses the feed was just asked about, `positions` the ones it
 * reported. Notifies everyone watching an aircraft that became active.
 */
export async function announceActive(asked, positions, now) {
  const reported = new Map(positions.map((position) => [position.icao24, position]))
  // Every address is checked, because silence has to be remembered too.
  const started = asked.filter((icao24) => becameActive(icao24, reported.has(icao24), now))
  if (!started.length) return

  const watching = await prisma.airWatchlist.findMany({ where: { icao24: { in: started } } })
  for (const entry of watching) await notifyActive(entry, reported.get(entry.icao24).onGround)
}
