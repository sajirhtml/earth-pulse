// The icons are drawn filled in, so each path has to be a closed shape.
export const PLACE_TYPES = {
  home: {
    label: 'Home',
    color: '#6fc2c9',
    iconPath: 'M12 2 1 11h3v11h6v-7h4v7h6V11h3L12 2z',
  },
  school: {
    label: 'School',
    color: '#cfe3e4',
    iconPath: 'M3 22V9l9-6 9 6v13h-6v-7H9v7H3z M6 10h2v2H6z M11 10h2v2h-2z M16 10h2v2h-2z',
  },
  restaurant: {
    label: 'Restaurant',
    color: '#d9a35f',
    iconPath: 'M11 9H9V2H7v7H5V2H3v7c0 2.12 1.66 3.84 3.75 3.97V22h2.5v-9.03C11.34 12.84 13 11.12 13 9V2h-2v7zm5-3v8h2.5v8H21V2c-2.76 0-5 2.24-5 4z',
  },
  work: {
    label: 'Work',
    color: '#ffffff',
    iconPath: 'M20 6h-4V4c0-1.11-.89-2-2-2h-4c-1.11 0-2 .89-2 2v2H4c-1.11 0-2 .89-2 2v11c0 1.11.89 2 2 2h16c1.11 0 2-.89 2-2V8c0-1.11-.89-2-2-2zm-6 0h-4V4h4v2z',
  },
  other: {
    label: 'Other',
    color: '#8a9a9d',
    iconPath: 'M12 2a8 8 0 0 0-8 8c0 5 8 12 8 12s8-7 8-12a8 8 0 0 0-8-8zm0 11a3 3 0 1 1 0-6 3 3 0 0 1 0 6z',
  },
}
