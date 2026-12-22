// Admin-only URLs. These all start with /api/admin.
import { Router } from 'express'
import { deleteUser, giveTemporaryPassword, listUsers, showStats, updateUser } from './adminController.js'
import { requireAdmin, requireLogin } from './requireLogin.js'

const router = Router()

// First check they are logged in, then check they are an admin.
router.use(requireLogin, requireAdmin)

router.get('/stats', showStats)
router.get('/users', listUsers)
router.patch('/users/:id', updateUser)
router.delete('/users/:id', deleteUser)
router.post('/users/:id/temporary-password', giveTemporaryPassword)

export default router
