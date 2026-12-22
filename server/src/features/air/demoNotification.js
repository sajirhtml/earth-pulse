// For demos: makes an "… is active" notification appear now, instead of waiting for a
// real aircraft to become active. Run it in server/:
//
//   npm run demo:notify                        the aircraft saved most recently
//   npm run demo:notify -- you@example.com     that person's most recent one
import { pathToFileURL } from 'node:url'
import { prisma } from '../../db.js'
import { notifyActive } from './notifier.js'

/** Returns { aircraft, owner }, or null if there is no saved aircraft to notify about. */
export async function createDemoNotification(email) {
  const entry = await prisma.airWatchlist.findFirst({
    where: email ? { user: { is: { email } } } : {},
    orderBy: { id: 'desc' },
    include: { user: true },
  })
  if (!entry) return null
  await notifyActive(entry, false)
  return {
    aircraft: entry.nickname || entry.callsign || entry.registration || entry.icao24,
    owner: entry.user.email,
  }
}

// Only when run as a command, not when the tests import it. Case is ignored because
// Windows may give the drive letter either way.
if (pathToFileURL(process.argv[1] ?? '').href.toLowerCase() === import.meta.url.toLowerCase()) {
  const made = await createDemoNotification(process.argv[2])
  if (made) {
    console.log(`Done: "${made.aircraft} is active" for ${made.owner}.`)
    console.log('It pops up in the app within 30 seconds.')
  } else {
    console.log('No saved aircraft found. Log in, save one to your watchlist, then run this again.')
    process.exitCode = 1
  }
  await prisma.$disconnect()
}
