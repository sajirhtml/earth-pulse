// Air module (Member 1). These URLs start with /api/air.
import { Router } from 'express'
import { getAircraft, getOneAircraft, searchAircraft } from './controller.js'

const router = Router()

router.get('/aircraft', getAircraft)
router.get('/aircraft/:hex', getOneAircraft)
router.get('/search', searchAircraft)

export default router
