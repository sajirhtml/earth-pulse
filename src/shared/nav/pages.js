// Every page that opens over the globe, by its path. Any other path shows the map.
import AccountPage from '../account/AccountPage'
import AdminPage from '../admin/AdminPage'

export const PAGES = {
  '/account': AccountPage,
  // One component for all three, so switching between them keeps what they share on screen
  '/admin': AdminPage,
  '/admin/reports': AdminPage,
  '/admin/announcements': AdminPage,
}
