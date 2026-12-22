import { useLive } from '../live/liveContext'
import useLiveData from '../live/useLiveData'
import { fetchStats } from './adminApi'

/** The numbers for admins, kept up to date: { users, online, admins, suspended, openReports }. Null at first. */
export default function useStats() {
  const { data, reload } = useLiveData(fetchStats, 'users')
  useLive('reports', reload)
  return data
}
