// Water module (Member 2). These URLs start with /api/water.
import { Router } from 'express'
import { requireLogin } from '../../shared/requireLogin.js'
import { getVessel, getVesselTrack, listVessels, searchVessels } from './controller.js'
import { addZone, deleteZone, listZones, updateZone } from './zonesController.js'

const router = Router()

function requireLoginWhenRecording(req, res, next) {
  if (req.query.record === '1') return requireLogin(req, res, next)
  next()
}

router.get('/vessels', listVessels)
router.get('/vessels/search', searchVessels)
router.get('/vessels/:mmsi/track', getVesselTrack)
router.get('/vessels/:mmsi', requireLoginWhenRecording, getVessel)

router.get('/zones', requireLogin, listZones)
router.post('/zones', requireLogin, addZone)
router.put('/zones/:id', requireLogin, updateZone)
router.delete('/zones/:id', requireLogin, deleteZone)

export default router
