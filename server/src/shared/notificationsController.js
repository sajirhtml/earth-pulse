// A user's own notifications: list them, and mark them read.
import { prisma } from '../db.js'
import { sendToUser } from './live.js'

const MOST_SHOWN = 50

// GET /api/notifications
export async function listNotifications(req, res) {
  const notifications = await prisma.notification.findMany({
    where: { userId: req.user.id },
    // By time and not by id: the online database doesn't always number rows in order.
    orderBy: [{ at: 'desc' }, { id: 'desc' }],
    take: MOST_SHOWN,
    omit: { userId: true, announcementId: true },
  })
  res.json({ notifications })
}

// POST /api/notifications/read  { ids }
// Takes the ids that were on screen, so one that arrives meanwhile stays unread.
export async function markNotificationsRead(req, res) {
  const ids = req.body?.ids
  if (!Array.isArray(ids) || ids.length > MOST_SHOWN * 2 || !ids.every(Number.isInteger)) {
    return res.status(400).json({ error: 'Say which notifications to mark as read' })
  }
  await prisma.notification.updateMany({ where: { id: { in: ids }, userId: req.user.id }, data: { read: true } })
  sendToUser(req.user.id, 'notifications') // their other devices
  res.sendStatus(204)
}
