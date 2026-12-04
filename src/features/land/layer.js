import LandLayer from './LandLayer'

export default {
  id: 'land',
  label: 'Land',
  description: 'Your location and road traffic',
  // 24×24 SVG path for the toggle button: a map pin
  iconPath:
    'M12 2.5a6.5 6.5 0 0 0-6.5 6.5c0 4.6 5.4 11 6 11.7a.7.7 0 0 0 1 0c.6-.7 6-7.1 6-11.7A6.5 6.5 0 0 0 12 2.5Zm0 9a2.5 2.5 0 1 1 0-5 2.5 2.5 0 0 1 0 5Z',
  defaultOn: false,
  Component: LandLayer,
}
