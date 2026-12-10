// Admin-only URLs. These all start with /api/admin.
import { Router } from 'express'
import { prisma } from '../db.js'
import { requireAdmin, requireLogin } from './requireLogin.js'

const router = Router()

// First check they are logged in, then check they are an admin.
router.use(requireLogin, requireAdmin)

router.get('/users', async (req, res) => {
  const users = await prisma.user.findMany({
    select: { id: true, name: true, email: true, role: true, createdAt: true },
    orderBy: { id: 'asc' },
  })
  res.json({ users })
})

export default router
