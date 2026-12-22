// A user's saved aircraft. Every query includes userId, so people only reach their own.
import { prisma } from '../../db.js'
import { removeNotifications } from '../../shared/notifications.js'
import { lookUp, reply } from './controller.js'
import { KEEP_MS } from './recorder.js'

const MAX_ENTRIES = 100 // also keeps the one bulk request to the feed a sensible size
const MAX_HISTORY_POINTS = 5000 // about three and a half days of non-stop flying
const MAX_TAGS = 8
const MAX_TAG_LENGTH = 20

// What the browser gets: tags as a list, and no userId.
const toEntry = ({ id, icao24, callsign, registration, nickname, notes, tags }) => ({
  id,
  icao24,
  callsign,
  registration,
  nickname,
  notes,
  tags: tags ? tags.split(',') : [],
})

// Optional text, trimmed. Null if it isn't text or is too long.
function optionalText(value, maxLength) {
  if (value === undefined) return ''
  if (typeof value !== 'string' || value.trim().length > maxLength) return null
  return value.trim()
}

// Optional list of tags, joined for the database. Null if any of it is invalid.
function joinTags(value) {
  if (value === undefined) return ''
  if (!Array.isArray(value)) return null
  const tags = new Map() // lower case -> as typed, so "Family" and "family" count once
  for (const item of value) {
    const tag = optionalText(item, MAX_TAG_LENGTH)
    if (tag === null || tag.includes(',')) return null
    if (tag && !tags.has(tag.toLowerCase())) tags.set(tag.toLowerCase(), tag)
  }
  return tags.size > MAX_TAGS ? null : [...tags.values()].join(',')
}

// The fields a user can write and change. Returns { error } if one is invalid.
function readDetails(body = {}) {
  const nickname = optionalText(body.nickname, 60)
  const notes = optionalText(body.notes, 1000)
  const tags = joinTags(body.tags)
  if (nickname === null) return { error: 'Keep the nickname to 60 characters' }
  if (notes === null) return { error: 'Keep the notes to 1000 characters' }
  if (tags === null) return { error: 'Use up to 8 tags of 20 characters each' }
  return { data: { nickname, notes, tags } }
}

const notFound = (res) => res.status(404).json({ error: 'That aircraft is not on your watchlist' })

// The :id in the URL, or null if it isn't a whole number.
const entryId = (req) => (/^\d{1,9}$/.test(req.params.id) ? Number(req.params.id) : null)

export async function listWatchlist(req, res) {
  const entries = await prisma.airWatchlist.findMany({
    where: { userId: req.user.id },
    orderBy: { id: 'desc' }, // newest first
  })
  res.json({ entries: entries.map(toEntry) })
}

export async function addToWatchlist(req, res) {
  const icao24 = typeof req.body?.icao24 === 'string' ? req.body.icao24.toUpperCase() : ''
  const callsign = optionalText(req.body?.callsign, 10)
  const registration = optionalText(req.body?.registration, 12)
  if (!/^[0-9A-F]{6}$/.test(icao24) || callsign === null || registration === null) {
    return res.status(400).json({ error: 'That is not an aircraft we can save' })
  }
  const details = readDetails(req.body)
  if (details.error) return res.status(400).json({ error: details.error })

  if ((await prisma.airWatchlist.count({ where: { userId: req.user.id } })) >= MAX_ENTRIES) {
    return res.status(400).json({ error: `A watchlist holds up to ${MAX_ENTRIES} aircraft. Delete one first.` })
  }

  try {
    // Fields are listed one by one, so the request can't choose the owner.
    const entry = await prisma.airWatchlist.create({
      data: { userId: req.user.id, icao24, callsign, registration, ...details.data },
    })
    res.status(201).json({ entry: toEntry(entry) })
  } catch (error) {
    // P2002 is Prisma's "this unique value already exists"
    if (error.code === 'P2002') return res.status(409).json({ error: 'That aircraft is already on your watchlist' })
    throw error
  }
}

export async function updateWatchlistEntry(req, res) {
  const id = entryId(req)
  if (id === null) return notFound(res)
  const details = readDetails(req.body)
  if (details.error) return res.status(400).json({ error: details.error })

  try {
    const entry = await prisma.airWatchlist.update({ where: { id, userId: req.user.id }, data: details.data })
    res.json({ entry: toEntry(entry) })
  } catch (error) {
    // P2025 is "no row matched": it doesn't exist, or it belongs to someone else
    if (error.code === 'P2025') return notFound(res)
    throw error
  }
}

export async function deleteWatchlistEntry(req, res) {
  const id = entryId(req)
  const entry = id === null ? null : await prisma.airWatchlist.findFirst({ where: { id, userId: req.user.id } })
  if (!entry) return notFound(res)
  await prisma.airWatchlist.deleteMany({ where: { id } })
  await removeNotifications(req.user.id, 'air', entry.icao24)
  res.sendStatus(204)
}

// Where one of your saved aircraft has been over the past week (see recorder.js).
export async function watchlistHistory(req, res) {
  const id = entryId(req)
  const entry = id === null ? null : await prisma.airWatchlist.findFirst({ where: { id, userId: req.user.id } })
  if (!entry) return notFound(res)

  const newest = await prisma.airPosition.findMany({
    where: { icao24: entry.icao24, at: { gte: new Date(Date.now() - KEEP_MS) } },
    orderBy: { at: 'desc' }, // so that if there are too many, the oldest are left out
    take: MAX_HISTORY_POINTS,
    select: { at: true, latitude: true, longitude: true, altitude: true, speed: true, heading: true, onGround: true },
  })
  res.json({ points: newest.reverse() })
}

// Where your saved aircraft are right now. The feeds take many addresses in one request.
// An aircraft that isn't broadcasting is simply missing from the answer.
export async function watchlistLive(req, res) {
  const entries = await prisma.airWatchlist.findMany({ where: { userId: req.user.id }, select: { icao24: true } })
  if (!entries.length) return res.json({ source: null, aircraft: [] })
  const addresses = entries.map((entry) => entry.icao24).sort()
  await reply(res, lookUp('hex', addresses.join(',')))
}
