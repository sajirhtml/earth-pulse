// Seeds a connected demo Dhaka road traffic network into MySQL for Land Module 2.
// Every segment starts and ends at a shared junction, so the roads form one continuous mesh.
// Run from server/: node --env-file=.env src/features/land/seedTraffic.js
// Pass --reset to replace existing Land traffic rows.
import { prisma } from '../../db.js'

const N = {
  uttara: [90.4005, 23.8695],
  kuril: [90.4150, 23.8220],
  banani: [90.4005, 23.7920],
  gulshan: [90.4148, 23.7925],
  gulshan2: [90.4167, 23.7765],
  badda: [90.4256, 23.7750],
  mohakhali: [90.4000, 23.7815],
  hatirjheelW: [90.3990, 23.7670],
  hatirjheelM: [90.4158, 23.7685],
  hatirjheelE: [90.4240, 23.7695],
  dhanmondi: [90.3765, 23.7465],
  satmasjidS: [90.3748, 23.7380],
  farmgate: [90.3905, 23.7568],
  shahbagh: [90.3958, 23.7385],
  motijheel: [90.4125, 23.7315],
  motijheelE: [90.4230, 23.7280],
}

const ROAD_SEGMENTS = [
  {
    name: 'Airport Road (Uttara - Kuril)',
    status: 'free',
    speedKmh: 52,
    freeFlowKmh: 60,
    coordinates: [N.uttara, [90.4045, 23.8510], [90.4090, 23.8350], N.kuril],
  },
  {
    name: 'Airport Road (Kuril - Banani)',
    status: 'moderate',
    speedKmh: 34,
    freeFlowKmh: 55,
    coordinates: [N.kuril, [90.4105, 23.8105], [90.4042, 23.7985], N.banani],
  },
  {
    name: 'Kemal Ataturk Avenue (Banani)',
    status: 'heavy',
    speedKmh: 16,
    freeFlowKmh: 40,
    coordinates: [N.banani, [90.4078, 23.7923], N.gulshan],
  },
  {
    name: 'Gulshan Avenue',
    status: 'moderate',
    speedKmh: 28,
    freeFlowKmh: 45,
    coordinates: [N.gulshan, [90.4158, 23.7845], N.gulshan2],
  },
  {
    name: 'Gulshan 2 - Badda Link',
    status: 'free',
    speedKmh: 36,
    freeFlowKmh: 45,
    coordinates: [N.gulshan2, [90.4220, 23.7760], N.badda],
  },
  {
    name: 'Pragati Sarani (Kuril - Badda)',
    status: 'heavy',
    speedKmh: 18,
    freeFlowKmh: 50,
    coordinates: [N.kuril, [90.4220, 23.8060], [90.4252, 23.7905], N.badda],
  },
  {
    name: 'Banani - Mohakhali Link',
    status: 'moderate',
    speedKmh: 26,
    freeFlowKmh: 45,
    coordinates: [N.banani, [90.4002, 23.7868], N.mohakhali],
  },
  {
    name: 'Mohakhali Flyover Corridor',
    status: 'free',
    speedKmh: 50,
    freeFlowKmh: 55,
    coordinates: [N.mohakhali, [90.3995, 23.7740], N.hatirjheelW],
  },
  {
    name: 'Hatirjheel Link Road',
    status: 'free',
    speedKmh: 46,
    freeFlowKmh: 50,
    coordinates: [N.hatirjheelW, [90.4075, 23.7705], N.hatirjheelM, N.hatirjheelE],
  },
  {
    name: 'Hatirjheel - Badda Link',
    status: 'moderate',
    speedKmh: 30,
    freeFlowKmh: 45,
    coordinates: [N.hatirjheelE, [90.4250, 23.7725], N.badda],
  },
  {
    name: 'Gulshan - Hatirjheel Link',
    status: 'moderate',
    speedKmh: 29,
    freeFlowKmh: 45,
    coordinates: [N.gulshan2, [90.4158, 23.7725], N.hatirjheelM],
  },
  {
    name: 'Farmgate - Mohakhali Link',
    status: 'heavy',
    speedKmh: 20,
    freeFlowKmh: 45,
    coordinates: [N.farmgate, [90.3955, 23.7695], N.mohakhali],
  },
  {
    name: 'Mirpur Road (Dhanmondi - Farmgate)',
    status: 'congested',
    speedKmh: 9,
    freeFlowKmh: 45,
    coordinates: [N.dhanmondi, [90.3788, 23.7565], [90.3860, 23.7580], N.farmgate],
  },
  {
    name: 'Kazi Nazrul Islam Ave (Farmgate - Shahbagh)',
    status: 'congested',
    speedKmh: 11,
    freeFlowKmh: 45,
    coordinates: [N.farmgate, [90.3935, 23.7495], N.shahbagh],
  },
  {
    name: 'Satmasjid Road (Dhanmondi)',
    status: 'moderate',
    speedKmh: 24,
    freeFlowKmh: 40,
    coordinates: [N.dhanmondi, [90.3712, 23.7450], N.satmasjidS],
  },
  {
    name: 'Dhanmondi - Shahbagh Connector',
    status: 'moderate',
    speedKmh: 22,
    freeFlowKmh: 40,
    coordinates: [N.satmasjidS, [90.3850, 23.7400], N.shahbagh],
  },
  {
    name: 'Shahbagh - Motijheel Connector',
    status: 'heavy',
    speedKmh: 14,
    freeFlowKmh: 35,
    coordinates: [N.shahbagh, [90.4015, 23.7355], [90.4070, 23.7330], N.motijheel],
  },
  {
    name: 'Motijheel Commercial Avenue',
    status: 'heavy',
    speedKmh: 15,
    freeFlowKmh: 38,
    coordinates: [N.motijheel, [90.4180, 23.7295], N.motijheelE],
  },
  {
    name: 'Motijheel - Hatirjheel Demo Connector',
    status: 'moderate',
    speedKmh: 24,
    freeFlowKmh: 45,
    coordinates: [N.motijheelE, [90.4220, 23.7480], N.hatirjheelE],
  },
]

// Synthetic past accidents for the demo history view; these are not verified real incidents.
// active: false + resolvedAt marks them as cleared; they are never shown as live incidents.
const ACCIDENT_HISTORY = [
  {
    type: 'accident',
    title: 'Three-vehicle collision at Mohakhali bus terminal',
    description: 'Rear-end collision on the flyover approach; left lane blocked for 40 minutes. All vehicles cleared.',
    severity: 'high',
    roadName: 'Mohakhali Flyover Corridor',
    latitude: 23.7815,
    longitude: 90.4000,
    reportedAt: new Date('2026-12-18T09:15:00+06:00'),
    resolvedAt: new Date('2026-12-18T10:05:00+06:00'),
    active: false,
  },
  {
    type: 'accident',
    title: 'Motorcycle and CNG collision near Gulshan 2',
    description: 'Minor injuries; traffic diverted via Hatirjheel Link Road until the scene was cleared.',
    severity: 'moderate',
    roadName: 'Gulshan Avenue',
    latitude: 23.7765,
    longitude: 90.4167,
    reportedAt: new Date('2026-12-14T17:40:00+06:00'),
    resolvedAt: new Date('2026-12-14T18:25:00+06:00'),
    active: false,
  },
  {
    type: 'accident',
    title: 'Bus hits divider on Airport Road',
    description: 'Northbound service lane closed briefly while the divider was repaired. No casualties.',
    severity: 'high',
    roadName: 'Airport Road (Uttara - Kuril)',
    latitude: 23.8350,
    longitude: 90.4090,
    reportedAt: new Date('2026-12-09T07:20:00+06:00'),
    resolvedAt: new Date('2026-12-09T08:10:00+06:00'),
    active: false,
  },
  {
    type: 'accident',
    title: 'Car-to-car crash at Farmgate intersection',
    description: 'Slow-moving queue formed on Kazi Nazrul Islam Ave; cleared by traffic police.',
    severity: 'moderate',
    roadName: 'Kazi Nazrul Islam Ave',
    latitude: 23.7500,
    longitude: 90.3930,
    reportedAt: new Date('2026-12-02T19:05:00+06:00'),
    resolvedAt: new Date('2026-12-02T19:50:00+06:00'),
    active: false,
  },
  {
    type: 'accident',
    title: 'Pedestrian hit near Shakbagh crossing',
    description: 'Ambulance response; one lane closed for 25 minutes during investigation.',
    severity: 'high',
    roadName: 'Shahbagh - Motijheel Connector',
    latitude: 23.7375,
    longitude: 90.4015,
    reportedAt: new Date('2026-11-25T13:10:00+06:00'),
    resolvedAt: new Date('2026-11-25T14:00:00+06:00'),
    active: false,
  },
  {
    type: 'accident',
    title: 'Minor fender bender on Pragati Sarani',
    description: 'Two cars collided while merging near Badda; vehicles moved to the shoulder.',
    severity: 'low',
    roadName: 'Pragati Sarani (Kuril - Badda)',
    latitude: 23.7905,
    longitude: 90.4252,
    reportedAt: new Date('2026-11-18T11:35:00+06:00'),
    resolvedAt: new Date('2026-11-18T11:55:00+06:00'),
    active: false,
  },
  {
    type: 'accident',
    title: 'Rear-end collision at Banani Kakoli crossing',
    description: 'Right lane blocked during morning rush hour; congestion spread to Kemal Ataturk Avenue.',
    severity: 'moderate',
    roadName: 'Kemal Ataturk Avenue (Banani)',
    latitude: 23.7923,
    longitude: 90.4078,
    reportedAt: new Date('2026-11-10T08:45:00+06:00'),
    resolvedAt: new Date('2026-11-10T09:30:00+06:00'),
    active: false,
  },
  {
    type: 'accident',
    title: 'Overturned delivery van near Motijheel',
    description: 'Van overturned on the commercial avenue; crane recovery took about an hour.',
    severity: 'high',
    roadName: 'Motijheel Commercial Avenue',
    latitude: 23.7295,
    longitude: 90.4180,
    reportedAt: new Date('2026-10-29T16:20:00+06:00'),
    resolvedAt: new Date('2026-10-29T17:35:00+06:00'),
    active: false,
  },
  {
    type: 'accident',
    title: 'Two-car collision near Gulshan 1 circle',
    description: 'Vehicles were moved to the shoulder after a short lane closure.',
    severity: 'moderate',
    roadName: 'Gulshan Avenue',
    latitude: 23.7808,
    longitude: 90.4162,
    reportedAt: new Date('2026-10-18T18:10:00+06:00'),
    resolvedAt: new Date('2026-10-18T18:55:00+06:00'),
    active: false,
  },
  {
    type: 'accident',
    title: 'CNG collision on Badda Link Road',
    description: 'One lane was blocked while the vehicles were cleared from the junction.',
    severity: 'low',
    roadName: 'Gulshan 2 - Badda Link',
    latitude: 23.7758,
    longitude: 90.4234,
    reportedAt: new Date('2026-10-06T12:25:00+06:00'),
    resolvedAt: new Date('2026-10-06T12:50:00+06:00'),
    active: false,
  },
  {
    type: 'accident',
    title: 'Motorcycle collision near Dhanmondi 27',
    description: 'Emergency response attended; traffic resumed after the lane was cleared.',
    severity: 'moderate',
    roadName: 'Mirpur Road',
    latitude: 23.7525,
    longitude: 90.3768,
    reportedAt: new Date('2026-09-22T20:05:00+06:00'),
    resolvedAt: new Date('2026-09-22T20:50:00+06:00'),
    active: false,
  },
  {
    type: 'accident',
    title: 'Bus and car collision at Kuril junction',
    description: 'Northbound traffic was diverted around the scene until the vehicles were removed.',
    severity: 'high',
    roadName: 'Airport Road (Uttara - Kuril)',
    latitude: 23.8220,
    longitude: 90.4150,
    reportedAt: new Date('2026-09-11T08:30:00+06:00'),
    resolvedAt: new Date('2026-09-11T09:35:00+06:00'),
    active: false,
  },
  {
    type: 'accident',
    title: 'Delivery van struck divider near Farmgate',
    description: 'A lane was temporarily closed during recovery and divider cleanup.',
    severity: 'moderate',
    roadName: 'Kazi Nazrul Islam Ave',
    latitude: 23.7568,
    longitude: 90.3905,
    reportedAt: new Date('2026-08-29T06:55:00+06:00'),
    resolvedAt: new Date('2026-08-29T07:40:00+06:00'),
    active: false,
  },
  {
    type: 'accident',
    title: 'Rickshaw and motorcycle collision near Shahbagh',
    description: 'Traffic police briefly held vehicles while the junction was cleared.',
    severity: 'low',
    roadName: 'Shahbagh - Motijheel Connector',
    latitude: 23.7385,
    longitude: 90.3958,
    reportedAt: new Date('2026-08-17T15:15:00+06:00'),
    resolvedAt: new Date('2026-08-17T15:45:00+06:00'),
    active: false,
  },
  {
    type: 'accident',
    title: 'Rear-end collision near Hatirjheel eastern link',
    description: 'Two vehicles were removed from the road; congestion eased shortly afterward.',
    severity: 'moderate',
    roadName: 'Hatirjheel - Badda Link',
    latitude: 23.7695,
    longitude: 90.4240,
    reportedAt: new Date('2026-08-03T19:30:00+06:00'),
    resolvedAt: new Date('2026-08-03T20:10:00+06:00'),
    active: false,
  },
  {
    type: 'accident',
    title: 'Car collision on Satmasjid Road',
    description: 'A brief shoulder obstruction was cleared after both vehicles were moved.',
    severity: 'low',
    roadName: 'Satmasjid Road (Dhanmondi)',
    latitude: 23.7380,
    longitude: 90.3748,
    reportedAt: new Date('2026-07-21T10:40:00+06:00'),
    resolvedAt: new Date('2026-07-21T11:05:00+06:00'),
    active: false,
  },
  {
    type: 'accident',
    title: 'Truck collision near Motijheel commercial area',
    description: 'The junction was managed by traffic police while the truck was moved aside.',
    severity: 'high',
    roadName: 'Motijheel Commercial Avenue',
    latitude: 23.7315,
    longitude: 90.4125,
    reportedAt: new Date('2026-07-02T09:00:00+06:00'),
    resolvedAt: new Date('2026-07-02T10:00:00+06:00'),
    active: false,
  },
  {
    type: 'accident',
    title: 'Minor collision near Mohakhali flyover',
    description: 'Vehicles were moved off the flyover approach after a short delay.',
    severity: 'low',
    roadName: 'Mohakhali Flyover Corridor',
    latitude: 23.7815,
    longitude: 90.4000,
    reportedAt: new Date('2026-06-15T13:20:00+06:00'),
    resolvedAt: new Date('2026-06-15T13:50:00+06:00'),
    active: false,
  },
]

const INCIDENTS = [
  {
    type: 'accident',
    title: 'Minor collision near Farmgate intersection',
    description: 'Two vehicles blocking the left northbound lane. Traffic police on site.',
    severity: 'high',
    roadName: 'Kazi Nazrul Islam Ave',
    latitude: 23.7565,
    longitude: 90.3908,
  },
  {
    type: 'roadworks',
    title: 'Drainage maintenance work',
    description: 'One lane narrowed for utility trench repairs until evening.',
    severity: 'moderate',
    roadName: 'Pragati Sarani',
    latitude: 23.7902,
    longitude: 90.4251,
  },
  {
    type: 'road_closed',
    title: 'Temporary diversion near Dhanmondi 27',
    description: 'Eastbound carriageway closed for repaving. Use Satmasjid Road.',
    severity: 'high',
    roadName: 'Mirpur Road',
    latitude: 23.7532,
    longitude: 90.3778,
  },
  {
    type: 'jam',
    title: 'Heavy evening queue at Banani',
    description: 'Slow-moving traffic approaching Kakoli crossing.',
    severity: 'moderate',
    roadName: 'Kemal Ataturk Avenue',
    latitude: 23.7924,
    longitude: 90.4076,
  },
  {
    type: 'flooding',
    title: 'Waterlogging after rain',
    description: 'Shallow standing water slowing vehicles near the commercial roundabout.',
    severity: 'low',
    roadName: 'Motijheel Commercial Avenue',
    latitude: 23.7298,
    longitude: 90.4176,
  },
]

const reset = process.argv.includes('--reset')

if (reset) {
  await prisma.landRoadSegment.deleteMany()
  await prisma.landTrafficIncident.deleteMany()
}

if ((await prisma.landRoadSegment.count()) === 0) {
  await prisma.landRoadSegment.createMany({ data: ROAD_SEGMENTS })
  console.log(`Seeded ${ROAD_SEGMENTS.length} road traffic segments.`)
} else {
  console.log('LandRoadSegment already has rows; skipped (pass --reset to replace).')
}

if ((await prisma.landTrafficIncident.count({ where: { active: true } })) === 0) {
  await prisma.landTrafficIncident.createMany({ data: INCIDENTS })
  console.log(`Seeded ${INCIDENTS.length} active traffic incidents.`)
} else {
  console.log('Active LandTrafficIncident rows already exist; skipped (pass --reset to replace).')
}

const existingHistory = await prisma.landTrafficIncident.findMany({
  where: { active: false, type: 'accident' },
  select: { title: true },
})
const existingHistoryTitles = new Set(existingHistory.map((incident) => incident.title))
const missingHistory = ACCIDENT_HISTORY.filter((incident) => !existingHistoryTitles.has(incident.title))
if (missingHistory.length) {
  await prisma.landTrafficIncident.createMany({ data: missingHistory })
  console.log(`Seeded ${missingHistory.length} additional synthetic past accidents into history.`)
} else {
  console.log('Synthetic accident history is already populated.')
}

await prisma.$disconnect()
