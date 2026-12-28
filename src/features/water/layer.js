import WaterLayer from './WaterLayer'
import WaterDashboard from './WaterDashboard'

export default {
  id: 'water',
  label: 'Water',
  description: 'Live ships, watchlists and zone activity',
  // 24×24 SVG path for the toggle button: a sailboat
  iconPath: 'M3 14h18l-2.6 4.2a2 2 0 0 1-1.7.8H7.3a2 2 0 0 1-1.7-.8L3 14Zm8-9.5V12H5.5L11 4.5Zm2 1.5 5 6h-5V6Z',
  defaultOn: false,
  Component: WaterLayer,
  Dashboard: WaterDashboard,
}
