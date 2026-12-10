// A user's notifications. They belong to watchlist entries, and every query goes through
// the entry's userId, so people only reach their own.
import { prisma } from '../../db.js'

const MOST_SHOWN = 50

export async function listNotifications(req, res) {
  const rows = await prisma.airNotification.findMany({
    where: { watch: { userId: req.user.id } },
    orderBy: { id: 'desc' }, // newest first
    take: MOST_SHOWN,
    include: { watch: true },
  })
  res.json({
    notifications: rows.map(({ id, at, onGround, read, watch }) => ({
      id,
      at,
      onGround,
      read,
      icao24: watch.icao24,
      nickname: watch.nickname,
      callsign: watch.callsign,
      registration: watch.registration,
    })),
  })
}

// Takes the ids that were on screen, so one that arrives meanwhile stays unread.
export async function markNotificationsRead(req, res) {
  const ids = req.body?.ids
  if (!Array.isArray(ids) || ids.length > MOST_SHOWN * 2 || !ids.every(Number.isInteger)) {
    return res.status(400).json({ error: 'Say which notifications to mark as read' })
  }
  await prisma.airNotification.updateMany({
    where: { id: { in: ids }, watch: { userId: req.user.id } },
    data: { read: true },
  })
  res.sendStatus(204)
}
