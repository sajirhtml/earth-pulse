// A user's saved areas and the traffic counted in them. Every query includes userId,
// so people only reach their own.
import { prisma } from '../../db.js'
import { sharedCircle } from './controller.js'
import { KEEP_MS } from './sampler.js'

const MAX_REGIONS = 5 // each one costs a request to the feed every five minutes
const MAX_NAME_LENGTH = 40

const toRegion = ({ id, name, latitude, longitude, radius }) => ({ id, name, latitude, longitude, radius })

const notFound = (res) => res.status(404).json({ error: 'That is not one of your areas' })

// The :id in the URL, or null if it isn't a whole number.
const regionId = (req) => (/^\d{1,9}$/.test(req.params.id) ? Number(req.params.id) : null)

const isBetween = (value, min, max) => typeof value === 'number' && value >= min && value <= max

export async function listRegions(req, res) {
  const regions = await prisma.airRegion.findMany({ where: { userId: req.user.id }, orderBy: { id: 'asc' } })
  res.json({ regions: regions.map(toRegion) })
}

export async function addRegion(req, res) {
  const { name, lat, lon, radius } = req.body ?? {}
  const trimmed = typeof name === 'string' ? name.trim() : ''
  if (!trimmed || trimmed.length > MAX_NAME_LENGTH) {
    return res.status(400).json({ error: `Give the area a name of up to ${MAX_NAME_LENGTH} characters` })
  }
  if (!isBetween(lat, -90, 90) || !isBetween(lon, -180, 180) || !isBetween(radius, 1, 250)) {
    return res.status(400).json({ error: 'That is not an area we can count' })
  }
  if ((await prisma.airRegion.count({ where: { userId: req.user.id } })) >= MAX_REGIONS) {
    return res.status(400).json({ error: `You can track up to ${MAX_REGIONS} areas. Remove one first.` })
  }

  // The same rounding the live map uses, so a count and a visitor can share one request.
  const [latitude, longitude, roundedRadius] = sharedCircle(lat, lon, radius)
  const region = await prisma.airRegion.create({
    data: { userId: req.user.id, name: trimmed, latitude, longitude, radius: roundedRadius },
  })
  res.status(201).json({ region: toRegion(region) })
}

export async function deleteRegion(req, res) {
  const id = regionId(req)
  // Its counts are deleted with it.
  const { count } = id === null ? { count: 0 } : await prisma.airRegion.deleteMany({ where: { id, userId: req.user.id } })
  if (!count) return notFound(res)
  res.sendStatus(204)
}

export async function regionTraffic(req, res) {
  const id = regionId(req)
  const region = id === null ? null : await prisma.airRegion.findFirst({ where: { id, userId: req.user.id } })
  if (!region) return notFound(res)

  const samples = await prisma.airTrafficSample.findMany({
    where: { regionId: region.id, at: { gte: new Date(Date.now() - KEEP_MS) } },
    orderBy: { at: 'asc' },
    select: { at: true, low: true, mid: true, high: true },
  })
  res.json({ samples })
}
