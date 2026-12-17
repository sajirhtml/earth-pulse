// A user's recent searches: the flights they picked from the search box.
// Every query includes userId, so people only reach their own.
import { prisma } from '../../db.js'

export const MAX_SEARCHES = 3

// What the browser gets: no userId.
const toSearch = ({ id, icao24, callsign, registration }) => ({ id, icao24, callsign, registration })

// Optional text, trimmed. Null if it isn't text or is too long.
function optionalText(value, maxLength) {
  if (value === undefined) return ''
  if (typeof value !== 'string' || value.trim().length > maxLength) return null
  return value.trim()
}

// GET /api/air/searches : your recent searches, newest first.
export async function listSearches(req, res) {
  const searches = await prisma.airRecentSearch.findMany({
    where: { userId: req.user.id },
    orderBy: { searchedAt: 'desc' },
    take: MAX_SEARCHES,
  })
  res.json({ searches: searches.map(toSearch) })
}

// POST /api/air/searches : remember a flight the user picked. Picking one again moves it to the front.
export async function addSearch(req, res) {
  const icao24 = typeof req.body?.icao24 === 'string' ? req.body.icao24.toUpperCase() : ''
  const callsign = optionalText(req.body?.callsign, 10)
  const registration = optionalText(req.body?.registration, 12)
  if (!/^[0-9A-F]{6}$/.test(icao24) || callsign === null || registration === null) {
    return res.status(400).json({ error: 'That is not a flight we can remember' })
  }

  // Fields are listed one by one, so the request can't choose the owner.
  const search = await prisma.airRecentSearch.upsert({
    where: { userId_icao24: { userId: req.user.id, icao24 } },
    create: { userId: req.user.id, icao24, callsign, registration },
    update: { callsign, registration, searchedAt: new Date() },
  })

  // Keep only the newest few.
  const kept = await prisma.airRecentSearch.findMany({
    where: { userId: req.user.id },
    orderBy: { searchedAt: 'desc' },
    take: MAX_SEARCHES,
    select: { id: true },
  })
  await prisma.airRecentSearch.deleteMany({
    where: { userId: req.user.id, id: { notIn: kept.map((row) => row.id) } },
  })

  res.status(201).json({ search: toSearch(search) })
}

// DELETE /api/air/searches/:id : forget one.
export async function deleteSearch(req, res) {
  const id = /^\d{1,9}$/.test(req.params.id) ? Number(req.params.id) : null
  const { count } = id === null ? { count: 0 } : await prisma.airRecentSearch.deleteMany({ where: { id, userId: req.user.id } })
  if (!count) return res.status(404).json({ error: 'That is not one of your recent searches' })
  res.sendStatus(204)
}

// DELETE /api/air/searches : forget all of them.
export async function clearSearches(req, res) {
  await prisma.airRecentSearch.deleteMany({ where: { userId: req.user.id } })
  res.sendStatus(204)
}
