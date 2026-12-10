// Air module (Member 1). These URLs start with /api/air.
import { Router } from 'express'
import { getAircraft } from './controller.js'

const router = Router()

router.get('/aircraft', getAircraft)

export default router
