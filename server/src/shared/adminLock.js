// For changes that must never leave the app without an admin.
import { prisma } from '../db.js'

/**
 * Runs `change` while nobody else can change who is an admin. If two admins remove each
 * other at the same moment, the second has to wait, and then sees what the first one did.
 *
 * change(tx, { actor, target, adminCount }) gets both accounts as they are now (null if
 * deleted) and makes its own decision. Inside it, use `tx` instead of `prisma`. Send
 * notifications after this returns: they need rows that are locked until then.
 */
export const withAdminLock = (actorId, targetId, change) =>
  prisma.$transaction(async (tx) => {
    const rows = await tx.$queryRaw`
      SELECT id, role, suspendedAt FROM User
      WHERE role = 'ADMIN' OR id IN (${actorId}, ${targetId})
      ORDER BY id FOR UPDATE`
    const find = (id) => rows.find((row) => row.id === id) ?? null
    return change(tx, {
      actor: find(actorId),
      target: find(targetId),
      adminCount: rows.filter((row) => row.role === 'ADMIN').length,
    })
  })
