// What the state from useReportStatus() is called, on a module's button and on the home page.
const NAMES = {
  live: 'Live data',
  demo: 'Not live', // demo traffic, or positions that were saved earlier
  loading: 'Refreshing',
  error: 'Feed error',
}

/** '' if there is nothing to say, for example because the module is off. */
export const statusName = (status) => NAMES[status?.state] ?? ''
