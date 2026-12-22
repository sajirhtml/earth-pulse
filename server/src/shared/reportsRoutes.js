// Your own problem reports. These URLs start with /api/reports. The admins' side is in adminRoutes.js.
import { Router } from 'express'
import { listMyReports, sendReport } from './reportsController.js'
import { requireLogin } from './requireLogin.js'

const router = Router()

router.get('/', requireLogin, listMyReports)
router.post('/', requireLogin, sendReport)

export default router
