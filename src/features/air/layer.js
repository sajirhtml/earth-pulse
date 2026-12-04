import AirLayer from './AirLayer'
import { PLANE_PATH } from './aircraft'

export default {
  id: 'air',
  label: 'Air',
  description: 'Live aircraft positions',
  iconPath: PLANE_PATH, // 24×24 SVG path for the toggle button
  defaultOn: true,
  Component: AirLayer,
}
