import { prisma } from '../../db.js'
import { cutText } from '../../shared/input.js'

export const KEEP_MS = 7 * 24 * 60 * 60 * 1000
const CLEANUP_MS = 60 * 60 * 1000

function numberOrNull(value) {
  if (value == null || value === '') return null
  const number = typeof value === 'number' ? value : Number(value)
  return Number.isFinite(number) ? number : null
}

function observedAt(value, fallback) {
  if (value == null || value === '') return fallback
  const text = String(value)
  if (/^\d{10}$/.test(text)) return new Date(Number(text) * 1000)
  if (/^\d{13}$/.test(text)) return new Date(Number(text))
  const timestamp = Date.parse(text)
  return Number.isFinite(timestamp) ? new Date(timestamp) : fallback
}

function textOrEmpty(value, maxLength) {
  return typeof value === 'string' ? cutText(value.trim(), maxLength) : ''
}

export function toPosition(feature, fetchedAt = new Date()) {
  const properties = feature?.properties ?? {}
  const coordinates = feature?.geometry?.coordinates
  const mmsi = String(properties.mmsi ?? '')
  if (
    !/^\d{9}$/.test(mmsi)
    || feature?.geometry?.type !== 'Point'
    || !Array.isArray(coordinates)
    || coordinates.length < 2
  ) return null

  const [longitude, latitude] = coordinates
  if (
    !Number.isFinite(longitude)
    || !Number.isFinite(latitude)
    || longitude < -180
    || longitude > 180
    || latitude < -90
    || latitude > 90
  ) return null

  const rawType = numberOrNull(properties.type)
  const rawDestination = properties.destination
    ?? properties.destination_reported
    ?? properties.particulars?.destination
    ?? ''
  return {
    mmsi,
    name: textOrEmpty(properties.name, 100),
    typeCode: rawType !== null && Number.isInteger(rawType) && rawType >= 0 && rawType <= 99 ? rawType : null,
    latitude,
    longitude,
    speed: numberOrNull(properties.sog),
    course: numberOrNull(properties.cog ?? properties.heading),
    destination: textOrEmpty(rawDestination, 120),
    observedAt: observedAt(properties.seen ?? properties.last_seen, fetchedAt),
  }
}

export async function recordAreaPositions(features, fetchedAt) {
  if (!Array.isArray(features)) return
  const rows = features.map((feature) => toPosition(feature, fetchedAt)).filter(Boolean)
  if (rows.length) await prisma.waterPosition.createMany({ data: rows, skipDuplicates: true })
}

export async function recordVesselDetails(feature) {
  const rawSeen = feature?.properties?.seen ?? feature?.properties?.last_seen
  if (rawSeen == null || rawSeen === '') return
  const row = toPosition(feature)
  if (!row) return

  const { mmsi, observedAt: reportAt, ...fields } = row
  const update = Object.fromEntries(
    Object.entries(fields).filter(([, value]) => value !== null && value !== ''),
  )
  await prisma.waterPosition.upsert({
    where: { mmsi_observedAt: { mmsi, observedAt: reportAt } },
    create: row,
    update,
  })
}

export function deleteExpiredPositions(now = Date.now()) {
  return prisma.waterPosition.deleteMany({
    where: { recordedAt: { lt: new Date(now - KEEP_MS) } },
  })
}

export function startPositionCleanup() {
  async function cleanup() {
    try {
      await deleteExpiredPositions()
    } catch (error) {
      console.warn(`Could not delete old vessel positions: ${error.message}`)
    }
    setTimeout(cleanup, CLEANUP_MS).unref()
  }
  cleanup()
}
