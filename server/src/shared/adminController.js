// Managing accounts. Only admins get here (see adminRoutes.js).
import { randomInt } from 'node:crypto'
import bcrypt from 'bcryptjs'
import { prisma } from '../db.js'
import { withAdminLock } from './adminLock.js'
import { idFromUrl, isText, pageOf } from './input.js'
import { onlineUserIds, recheckUser, sendToAdmins } from './live.js'
import { notify } from './notifications.js'

const PER_PAGE = 20
const TEMPORARY_MS = 24 * 60 * 60 * 1000

// What people save: the list's name in schema.prisma, and what to call it. Admins see how many
// there are, never what they are. Water and Land can add a line for each table of theirs.
const SAVED = {
  airWatchlist: 'Watched aircraft',
  airRegions: 'Tracked areas',
  waterZones: 'Water zones',
  waterWatchlist: 'Watched vessels',
}

// GET /api/admin/stats
export async function showStats(req, res) {
  const [users, admins, suspended, openReports] = await Promise.all([
    prisma.user.count(),
    prisma.user.count({ where: { role: 'ADMIN' } }),
    prisma.user.count({ where: { suspendedAt: { not: null } } }),
    prisma.report.count({ where: { closedAt: null } }),
  ])
  res.json({ users, admins, suspended, online: onlineUserIds().size, openReports })
}

// GET /api/admin/users?q=ana&show=suspended&page=2
export async function listUsers(req, res) {
  const { q, show } = req.query
  // The database reads % and _ as "anything". With a \ in front they are ordinary letters.
  const text = isText(q) ? q.trim().slice(0, 100).replace(/[\\%_]/g, '\\$&') : ''
  const where = { OR: [{ name: { contains: text } }, { email: { contains: text } }] }
  if (show === 'admins') where.role = 'ADMIN'
  if (show === 'suspended') where.suspendedAt = { not: null }

  const total = await prisma.user.count({ where })
  const { page, pages, skip, take } = pageOf(req.query.page, total, PER_PAGE)
  const rows = await prisma.user.findMany({
    where,
    orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
    skip,
    take,
    include: { _count: true }, // how many rows of each table belong to them
  })

  const online = onlineUserIds()
  // Fields are listed one by one, so the password hash can't slip in.
  const users = rows.map((user) => ({
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role,
    createdAt: user.createdAt,
    lastLoginAt: user.lastLoginAt,
    suspended: Boolean(user.suspendedAt),
    temporaryPassword: Boolean(user.temporaryPasswordUntil),
    online: online.has(user.id),
    saved: Object.entries(SAVED).map(([list, what]) => ({ what, count: user._count[list] })),
  }))
  res.json({ users, total, page, pages })
}

/**
 * What every change to an account has in common: who may make it, and who hears about it.
 *
 * change(tx, target) makes the change. It returns nothing, { same: true } if there was nothing
 * to change, or { status, error } if it can't be done. This sends that error and returns false;
 * otherwise it returns the result, and the caller answers.
 */
async function changeAccount(req, res, change, { evenAdmins = false } = {}) {
  const id = idFromUrl(req)
  const result = await withAdminLock(req.user.id, id ?? 0, (tx, { actor, target }) => {
    // Checked again here, because another admin may have removed them a moment ago.
    if (actor?.role !== 'ADMIN') return { status: 403, error: 'Admins only' }
    if (!target) return { status: 404, error: 'That account no longer exists' }
    if (target.id === actor.id) return { status: 409, error: 'You can not do this to your own account' }
    // Admins can't throw each other out in one step.
    if (target.role === 'ADMIN' && !evenAdmins) return { status: 409, error: 'Take away their admin rights first' }
    return change(tx, target)
  })
  if (result?.error) {
    res.status(result.status).json({ error: result.error })
    return false
  }
  if (!result?.same) {
    recheckUser(id) // their open pages find out within a second
    sendToAdmins('users')
  }
  return result ?? {}
}

// PATCH /api/admin/users/:id  { role: 'USER' or 'ADMIN' }  or  { suspended: true or false }
export async function updateUser(req, res) {
  const { role, suspended } = req.body ?? {}
  const roleGiven = role === 'USER' || role === 'ADMIN'
  const suspendedGiven = typeof suspended === 'boolean'
  // One of the two, and not both
  if (roleGiven === suspendedGiven) return res.status(400).json({ error: 'Send a role, or whether to suspend them' })
  const done = roleGiven ? await changeRole(req, res, role) : await changeSuspended(req, res, suspended)
  if (done) res.sendStatus(204)
}

async function changeRole(req, res, role) {
  const change = async (tx, target) => {
    if (target.role === role) return { same: true }
    if (target.suspendedAt) return { status: 409, error: 'Reactivate this account first' }
    await tx.user.update({ where: { id: target.id }, data: { role } })
  }
  const done = await changeAccount(req, res, change, { evenAdmins: true })
  if (done && !done.same) {
    await notify([idFromUrl(req)], role === 'ADMIN'
      ? { title: 'You are now an admin', body: 'You can manage accounts, answer problem reports and send announcements.', target: '/admin' }
      : { title: 'You are no longer an admin', body: 'Your account and everything you saved stay as they are.' })
  }
  return done
}

const changeSuspended = (req, res, suspended) =>
  changeAccount(req, res, async (tx, target) => {
    if (Boolean(target.suspendedAt) === suspended) return { same: true }
    // Raising the version ends their logins for good, so reactivating doesn't bring them back.
    const data = suspended ? { suspendedAt: new Date(), sessionVersion: { increment: 1 } } : { suspendedAt: null }
    await tx.user.update({ where: { id: target.id }, data })
  })

// DELETE /api/admin/users/:id
export async function deleteUser(req, res) {
  const done = await changeAccount(req, res, async (tx, target) => {
    await tx.user.delete({ where: { id: target.id } }) // their saved things go with them
  })
  if (done) res.sendStatus(204)
}

// Three groups of four, such as k7mp-x2dv-9hqa. Left out: i, l, o, 0 and 1, which look alike.
function makePassword() {
  const letters = 'abcdefghjkmnpqrstuvwxyz23456789'
  const group = () => Array.from({ length: 4 }, () => letters[randomInt(letters.length)]).join('')
  return [group(), group(), group()].join('-')
}

// POST /api/admin/users/:id/temporary-password
// For someone who forgot theirs. This answer is the only place it can be seen: the database
// keeps a hash. They log in with it, and then have to choose their own.
export async function giveTemporaryPassword(req, res) {
  const password = makePassword()
  const hash = await bcrypt.hash(password, 10) // slow, so not while other admins wait for the lock
  const until = new Date(Date.now() + TEMPORARY_MS)
  const done = await changeAccount(req, res, async (tx, target) => {
    await tx.user.update({
      where: { id: target.id },
      data: { password: hash, temporaryPasswordUntil: until, sessionVersion: { increment: 1 } },
    })
  })
  if (done) res.json({ password, until })
}
