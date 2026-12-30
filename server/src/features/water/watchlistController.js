// A user's saved vessels. Every query includes userId, so people only see their own list.
import { prisma } from '../../db.js'
import { idFromUrl } from '../../shared/input.js'
import { removeNotifications } from '../../shared/notifications.js'

const MAX_ENTRIES = 100
const MAX_NAME_LENGTH = 100
const MAX_NOTES_LENGTH = 1000

const toEntry = ({ id, mmsi, name, notes, createdAt }) => ({ id, mmsi, name, notes, createdAt })
const notFound = (res) => res.status(404).json({ error: 'That vessel is not on your watchlist' })

function readDetails(body = {}) {
  if (body.name !== undefined && typeof body.name !== 'string') return { error: 'Vessel name must be text' }
  if (body.notes !== undefined && typeof body.notes !== 'string') return { error: 'Notes must be text' }
  const name = body.name?.trim() ?? ''
  const notes = body.notes?.trim() ?? ''
  if (name.length > MAX_NAME_LENGTH) return { error: `Keep the vessel name to ${MAX_NAME_LENGTH} characters` }
  if (notes.length > MAX_NOTES_LENGTH) return { error: `Keep notes to ${MAX_NOTES_LENGTH} characters` }
  return { data: { name, notes } }
}

function readEntry(body = {}) {
  const mmsi = typeof body.mmsi === 'string' ? body.mmsi.trim() : ''
  if (!/^\d{9}$/.test(mmsi)) return { error: 'MMSI must be nine digits' }
  const details = readDetails(body)
  if (details.error) return details
  return { data: { mmsi, ...details.data } }
}

export async function listWatchlist(req, res) {
  const entries = await prisma.waterWatchlist.findMany({
    where: { userId: req.user.id },
    orderBy: { id: 'desc' },
  })
  res.json({ entries: entries.map(toEntry) })
}

export async function addToWatchlist(req, res) {
  const parsed = readEntry(req.body)
  if (parsed.error) return res.status(400).json({ error: parsed.error })
  if ((await prisma.waterWatchlist.count({ where: { userId: req.user.id } })) >= MAX_ENTRIES) {
    return res.status(400).json({ error: `A watchlist holds up to ${MAX_ENTRIES} vessels. Delete one first.` })
  }

  try {
    const entry = await prisma.waterWatchlist.create({ data: { userId: req.user.id, ...parsed.data } })
    res.status(201).json({ entry: toEntry(entry) })
  } catch (error) {
    if (error.code === 'P2002') return res.status(409).json({ error: 'That vessel is already on your watchlist' })
    throw error
  }
}

export async function updateWatchlistEntry(req, res) {
  const id = idFromUrl(req)
  if (id === null) return notFound(res)
  const details = readDetails(req.body)
  if (details.error) return res.status(400).json({ error: details.error })

  const { count } = await prisma.waterWatchlist.updateMany({
    where: { id, userId: req.user.id },
    data: details.data,
  })
  if (!count) return notFound(res)
  const entry = await prisma.waterWatchlist.findFirst({ where: { id, userId: req.user.id } })
  res.json({ entry: toEntry(entry) })
}

export async function deleteWatchlistEntry(req, res) {
  const id = idFromUrl(req)
  const entry = id === null ? null : await prisma.waterWatchlist.findFirst({ where: { id, userId: req.user.id } })
  if (!entry) return notFound(res)
  await prisma.waterWatchlist.deleteMany({ where: { id, userId: req.user.id } })
  await removeNotifications(req.user.id, 'water', entry.mmsi)
  res.sendStatus(204)
}
