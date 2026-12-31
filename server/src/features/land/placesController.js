// Saved places handlers for Land Module 3 (/api/land/places).
import { prisma } from '../../db.js'
import { parseNumericId, validCoords } from './geo.js'

const MAX_PLACES_PER_USER = 50
const PLACE_CATEGORIES = new Set(['home', 'school', 'restaurant', 'work', 'other'])

export function validatePlaceInput(body) {
  const name = typeof body?.name === 'string' ? body.name.trim() : ''
  const category =
    body?.category == null
      ? 'other'
      : typeof body.category === 'string'
        ? body.category.trim().toLowerCase()
        : ''
  const latitude = Number(body?.latitude)
  const longitude = Number(body?.longitude)

  if (!name || name.length > 40) {
    return { error: 'Give the place a name of up to 40 characters' }
  }
  if (!PLACE_CATEGORIES.has(category)) {
    return { error: 'Choose home, school, restaurant, work, or other for the place type' }
  }
  if (!validCoords(latitude, longitude)) {
    return { error: 'Give valid latitude and longitude coordinates' }
  }
  return { data: { name, category, latitude, longitude } }
}

export function createPlacesHandlers(db = prisma) {
  async function listPlaces(req, res) {
    const places = await db.landPlace.findMany({
      where: { userId: req.user.id },
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
      select: { id: true, name: true, category: true, latitude: true, longitude: true, createdAt: true },
    })
    res.json({ places })
  }

  async function createPlace(req, res) {
    const { data, error } = validatePlaceInput(req.body)
    if (error) return res.status(400).json({ error })

    const count = await db.landPlace.count({ where: { userId: req.user.id } })
    if (count >= MAX_PLACES_PER_USER) {
      return res.status(400).json({ error: `You can save up to ${MAX_PLACES_PER_USER} places` })
    }

    const place = await db.landPlace.create({
      data: { ...data, userId: req.user.id },
      select: { id: true, name: true, category: true, latitude: true, longitude: true, createdAt: true },
    })
    res.status(201).json({ place })
  }

  async function deletePlace(req, res) {
    const id = parseNumericId(req.params.id)
    if (!id) return res.status(404).json({ error: 'No such saved place' })

    const existing = await db.landPlace.findUnique({
      where: { id },
      select: { id: true, userId: true },
    })
    if (!existing) return res.status(404).json({ error: 'No such saved place' })
    if (existing.userId !== req.user.id) {
      return res.status(403).json({ error: 'You can only delete your own places' })
    }

    await db.landPlace.delete({ where: { id } })
    res.sendStatus(204)
  }

  return { listPlaces, createPlace, deletePlace }
}

const handlers = createPlacesHandlers()
export const { listPlaces, createPlace, deletePlace } = handlers
