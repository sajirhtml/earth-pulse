// Announcements: a message from an admin to everyone. Each person gets it under their bell.
import { prisma } from '../db.js'
import { idFromUrl, isText } from './input.js'
import { onlineUserIds, sendToAdmins, sendToUser } from './live.js'

const MAX_TITLE = 120
const MAX_BODY = 1000

const showInOpenPages = () => {
  for (const userId of onlineUserIds()) sendToUser(userId, 'notifications')
  sendToAdmins('announcements')
}

// GET /api/admin/announcements
export async function listAnnouncements(req, res) {
  const rows = await prisma.announcement.findMany({
    orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
    take: 50,
    include: { sentBy: { select: { name: true } } },
  })
  res.json({
    announcements: rows.map(({ id, title, body, createdAt, sentBy }) => ({
      id, title, body, createdAt, sentBy: sentBy?.name ?? null, // empty if that admin's account is gone
    })),
  })
}

// POST /api/admin/announcements  { title, body (optional) }
export async function sendAnnouncement(req, res) {
  const { title, body = '' } = req.body ?? {}
  if (!isText(title) || !title.trim() || title.trim().length > MAX_TITLE) {
    return res.status(400).json({ error: `Give it a title of up to ${MAX_TITLE} characters` })
  }
  if (!isText(body) || body.trim().length > MAX_BODY) {
    return res.status(400).json({ error: 'Keep the message under 1,000 characters' })
  }

  // Both are saved, or neither: nobody gets half an announcement.
  const { announcement, sentTo } = await prisma.$transaction(async (tx) => {
    const data = { title: title.trim(), body: body.trim(), createdAt: new Date(), sentById: req.user.id }
    const announcement = await tx.announcement.create({ data })
    // One statement for everybody, however many there are.
    const sentTo = await tx.$executeRaw`
      INSERT INTO Notification (userId, title, body, at, announcementId)
      SELECT id, ${data.title}, ${data.body}, ${data.createdAt}, ${announcement.id}
      FROM User WHERE suspendedAt IS NULL`
    return { announcement, sentTo }
  })
  showInOpenPages()
  const { id, createdAt } = announcement
  res.status(201).json({ announcement: { id, title: announcement.title, body: announcement.body, createdAt }, sentTo })
}

// DELETE /api/admin/announcements/:id
// Also takes it out of everyone's notifications, because those rows are deleted with it.
export async function deleteAnnouncement(req, res) {
  const { count } = await prisma.announcement.deleteMany({ where: { id: idFromUrl(req) ?? 0 } })
  if (!count) return res.status(404).json({ error: 'That announcement is already gone' })
  showInOpenPages()
  res.sendStatus(204)
}
