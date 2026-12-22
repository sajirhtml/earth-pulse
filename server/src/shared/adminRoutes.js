// Admin-only URLs. These all start with /api/admin.
import { Router } from 'express'
import { deleteUser, giveTemporaryPassword, listUsers, showStats, updateUser } from './adminController.js'
import { deleteAnnouncement, listAnnouncements, sendAnnouncement } from './announcementsController.js'
import { closeReport, listReports } from './reportsController.js'
import { requireAdmin, requireLogin } from './requireLogin.js'

const router = Router()

// First check they are logged in, then check they are an admin.
router.use(requireLogin, requireAdmin)

router.get('/stats', showStats)
router.get('/users', listUsers)
router.patch('/users/:id', updateUser)
router.delete('/users/:id', deleteUser)
router.post('/users/:id/temporary-password', giveTemporaryPassword)

router.get('/reports', listReports)
router.post('/reports/:id/close', closeReport)

router.get('/announcements', listAnnouncements)
router.post('/announcements', sendAnnouncement)
router.delete('/announcements/:id', deleteAnnouncement)

export default router
