// Water module (Member 2). These URLs start with /api/water.
import { Router } from 'express'
import { getVessel, getVesselTrack, listVessels, searchVessels } from './controller.js'

const router = Router()

router.get('/vessels', listVessels)
router.get('/vessels/search', searchVessels)
router.get('/vessels/:mmsi/track', getVesselTrack)
router.get('/vessels/:mmsi', getVessel)

export default router
