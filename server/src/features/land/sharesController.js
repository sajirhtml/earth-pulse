// Opt-in expiring live location sharing handlers for Land Module 3 (/api/land/shares & /api/land/shared/:token).
import { randomBytes } from 'node:crypto'
import { prisma } from '../../db.js'
import { parseNumericId, validCoords } from './geo.js'

const ALLOWED_HOURS = new Set([1, 4, 24])
const MAX_ACTIVE_SHARES = 10

export function createSharesHandlers(db = prisma) {
  async function listShares(req, res) {
    const now = new Date()
    const shares = await db.landShare.findMany({
      where: { userId: req.user.id, expiresAt: { gt: now } },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      select: {
        id: true,
        token: true,
        expiresAt: true,
        latitude: true,
        longitude: true,
        accuracy: true,
        updatedAt: true,
        createdAt: true,
      },
    })
    res.json({ shares })
  }

  async function createShare(req, res) {
    const rawHours = req.body?.hours == null ? 1 : Number(req.body.hours)
    if (!ALLOWED_HOURS.has(rawHours)) {
      return res.status(400).json({ error: 'Share duration must be 1, 4, or 24 hours' })
    }

    const now = new Date()
    const activeCount = await db.landShare.count({
      where: { userId: req.user.id, expiresAt: { gt: now } },
    })
    if (activeCount >= MAX_ACTIVE_SHARES) {
      return res.status(400).json({ error: `You can have at most ${MAX_ACTIVE_SHARES} active share links` })
    }

    const lat = req.body?.latitude == null ? null : Number(req.body.latitude)
    const lng = req.body?.longitude == null ? null : Number(req.body.longitude)
    const acc = req.body?.accuracy == null ? null : Number(req.body.accuracy)
    const hasInitial = lat != null && lng != null && validCoords(lat, lng)

    const token = randomBytes(24).toString('base64url')
    const expiresAt = new Date(now.getTime() + rawHours * 60 * 60 * 1000)

    const share = await db.landShare.create({
      data: {
        userId: req.user.id,
        token,
        expiresAt,
        latitude: hasInitial ? lat : null,
        longitude: hasInitial ? lng : null,
        accuracy: hasInitial && Number.isFinite(acc) && acc >= 0 ? acc : null,
        updatedAt: hasInitial ? now : null,
      },
      select: {
        id: true,
        token: true,
        expiresAt: true,
        latitude: true,
        longitude: true,
        accuracy: true,
        updatedAt: true,
        createdAt: true,
      },
    })
    res.status(201).json({ share })
  }

  async function deleteShare(req, res) {
    const id = parseNumericId(req.params.id)
    if (!id) return res.status(404).json({ error: 'No such share link' })

    const existing = await db.landShare.findUnique({
      where: { id },
      select: { id: true, userId: true },
    })
    if (!existing) return res.status(404).json({ error: 'No such share link' })
    if (existing.userId !== req.user.id) {
      return res.status(403).json({ error: 'You can only revoke your own share links' })
    }

    await db.landShare.delete({ where: { id } })
    res.sendStatus(204)
  }

  async function updateShareLocation(req, res) {
    const latitude = Number(req.body?.latitude)
    const longitude = Number(req.body?.longitude)
    const accuracy = req.body?.accuracy == null ? null : Number(req.body.accuracy)
    if (!validCoords(latitude, longitude)) {
      return res.status(400).json({ error: 'Give valid latitude and longitude coordinates' })
    }
    if (accuracy !== null && (!Number.isFinite(accuracy) || accuracy < 0)) {
      return res.status(400).json({ error: 'Accuracy must be non-negative' })
    }

    const now = new Date()
    const result = await db.landShare.updateMany({
      where: { userId: req.user.id, expiresAt: { gt: now } },
      data: {
        latitude,
        longitude,
        accuracy,
        updatedAt: now,
      },
    })
    res.json({ updated: result.count, updatedAt: now })
  }

  async function getSharedLocation(req, res) {
    const token = typeof req.params.token === 'string' ? req.params.token.trim() : ''
    if (!/^[A-Za-z0-9_-]{16,40}$/.test(token)) {
      return res.status(404).json({ error: 'This share link has expired or been revoked' })
    }

    const share = await db.landShare.findUnique({
      where: { token },
      select: {
        expiresAt: true,
        latitude: true,
        longitude: true,
        accuracy: true,
        updatedAt: true,
        user: { select: { name: true } },
      },
    })

    if (!share || new Date(share.expiresAt) <= new Date()) {
      return res.status(404).json({ error: 'This share link has expired or been revoked' })
    }

    res.json({
      share: {
        ownerName: share.user?.name ?? 'User',
        latitude: share.latitude,
        longitude: share.longitude,
        accuracy: share.accuracy,
        updatedAt: share.updatedAt,
        expiresAt: share.expiresAt,
      },
    })
  }

  return { listShares, createShare, deleteShare, updateShareLocation, getSharedLocation }
}

const handlers = createSharesHandlers()
export const { listShares, createShare, deleteShare, updateShareLocation, getSharedLocation } = handlers
