// A user's recent searches: the flights they picked from the search box.
// Every query includes userId, so people only reach their own.
import { prisma } from '../../db.js'
import { idFromUrl } from '../../shared/input.js'
import { readAircraft } from './input.js'

const MAX_SEARCHES = 3

// What the browser gets: no userId.
const toSearch = ({ id, icao24, callsign, registration }) => ({ id, icao24, callsign, registration })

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
  const aircraft = readAircraft(req.body)
  if (!aircraft) return res.status(400).json({ error: 'That is not a flight we can remember' })
  const { icao24, callsign, registration } = aircraft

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
  const id = idFromUrl(req)
  const { count } = id === null ? { count: 0 } : await prisma.airRecentSearch.deleteMany({ where: { id, userId: req.user.id } })
  if (!count) return res.status(404).json({ error: 'That is not one of your recent searches' })
  res.sendStatus(204)
}

// DELETE /api/air/searches : forget all of them.
export async function clearSearches(req, res) {
  await prisma.airRecentSearch.deleteMany({ where: { userId: req.user.id } })
  res.sendStatus(204)
}
