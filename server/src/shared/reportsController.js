// Problem reports: people send them, admins answer and close them.
import { prisma } from '../db.js'
import { cutText, idFromUrl, isText, pageOf } from './input.js'
import { sendToAdmins, sendToUser } from './live.js'
import { notify } from './notifications.js'

const TOPICS = ['air', 'water', 'land', 'account', 'other'] // named in src/shared/reports/topics.js
const MAX_LENGTH = 1000
const MAX_OPEN = 5
const PER_PAGE = 20

// What both the sender and the admins see.
const toReport = ({ id, topic, message, answer, createdAt, closedAt }) => ({ id, topic, message, answer, createdAt, closedAt })

const shorten = (text) => (text.length > 140 ? `${cutText(text, 139)}…` : text)

// GET /api/reports: your own, newest first
export async function listMyReports(req, res) {
  const reports = await prisma.report.findMany({
    where: { userId: req.user.id },
    orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
    take: 50,
  })
  res.json({ reports: reports.map(toReport) })
}

// POST /api/reports  { topic, message }
export async function sendReport(req, res) {
  const { topic, message } = req.body ?? {}
  const text = isText(message) ? message.trim() : ''
  if (!TOPICS.includes(topic)) return res.status(400).json({ error: 'Choose what the problem is about' })
  if (!text || text.length > MAX_LENGTH) {
    return res.status(400).json({ error: 'Describe the problem in up to 1,000 characters' })
  }

  const userId = req.user.id
  const report = await prisma.$transaction(async (tx) => {
    // Holds on to their own row, so reports sent at the same moment are counted one by one.
    await tx.$queryRaw`SELECT id FROM User WHERE id = ${userId} FOR UPDATE`
    if ((await tx.report.count({ where: { userId, closedAt: null } })) >= MAX_OPEN) return null
    return tx.report.create({ data: { userId, topic, message: text } })
    // So that the count includes reports saved while this one waited. By default TiDB, the online
    // database, counts them as they were before the wait.
  }, { isolationLevel: 'ReadCommitted' })
  if (!report) {
    return res.status(409).json({ error: `You have ${MAX_OPEN} open reports. Wait until an admin has answered one.` })
  }

  const admins = await prisma.user.findMany({ where: { role: 'ADMIN' }, select: { id: true } })
  sendToAdmins('reports')
  sendToUser(userId, 'reports') // their other devices
  await notify(admins.map(({ id }) => id), {
    title: 'New problem report',
    body: `${req.user.name}: ${shorten(text)}`,
    target: '/admin/reports',
  })
  res.status(201).json({ report: toReport(report) })
}

// GET /api/admin/reports?show=closed&page=2
export async function listReports(req, res) {
  const closed = req.query.show === 'closed'
  const where = { closedAt: closed ? { not: null } : null }
  const total = await prisma.report.count({ where })
  const { page, pages, skip, take } = pageOf(req.query.page, total, PER_PAGE)
  const reports = await prisma.report.findMany({
    where,
    // Open: whoever has waited longest is first. Closed: the latest is first.
    orderBy: closed ? [{ closedAt: 'desc' }, { id: 'desc' }] : [{ createdAt: 'asc' }, { id: 'asc' }],
    skip,
    take,
    include: { user: { select: { id: true, name: true, email: true } }, closedBy: { select: { name: true } } },
  })
  res.json({
    reports: reports.map((report) => ({
      ...toReport(report),
      user: report.user,
      closedBy: report.closedBy?.name ?? null, // empty if that admin's account is gone
    })),
    total,
    page,
    pages,
  })
}

// POST /api/admin/reports/:id/close  { answer (optional) }
export async function closeReport(req, res) {
  const { answer = '' } = req.body ?? {}
  if (!isText(answer) || answer.trim().length > MAX_LENGTH) {
    return res.status(400).json({ error: 'Keep the answer under 1,000 characters' })
  }
  const text = answer.trim()
  const id = idFromUrl(req) ?? 0

  // Only changes a report that is still open, so of two admins answering at once, one wins.
  const { count } = await prisma.report.updateMany({
    where: { id, closedAt: null },
    data: { answer: text, closedAt: new Date(), closedById: req.user.id },
  })
  const report = await prisma.report.findUnique({ where: { id } })
  if (!report) return res.status(404).json({ error: 'That report no longer exists' })
  if (!count) return res.status(409).json({ error: 'Another admin has already closed this report' })

  sendToAdmins('reports')
  sendToUser(report.userId, 'reports')
  await notify([report.userId], {
    title: text ? 'Your report was answered' : 'Your report was closed',
    body: text || shorten(report.message),
    target: '/account',
  })
  res.sendStatus(204)
}
