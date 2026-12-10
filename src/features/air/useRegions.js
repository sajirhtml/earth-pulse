import { useEffect, useState } from 'react'
import { useAuth } from '../../shared/auth/authContext'
import { createRegion, fetchRegions, removeRegion } from './regionsApi'

const NOTHING = []

/** The logged-in user's saved areas. Empty when logged out. */
export default function useRegions() {
  const { user } = useAuth()
  const userId = user?.id ?? null
  // Remembering whose list this is means a log out or a different log in hides it at once.
  const [list, setList] = useState({ userId: null, regions: NOTHING, error: '' })
  const loaded = userId != null && list.userId === userId

  useEffect(() => {
    if (userId == null) return
    let active = true
    fetchRegions()
      .then((regions) => active && setList({ userId, regions, error: '' }))
      .catch((error) => active && setList({ userId, regions: NOTHING, error: error.message }))
    return () => {
      active = false
    }
  }, [userId])

  const change = (update) => setList((current) => ({ ...current, regions: update(current.regions) }))

  return {
    loggedIn: userId != null,
    loaded,
    error: loaded ? list.error : '',
    regions: loaded ? list.regions : NOTHING,
    add: async (fields) => {
      const region = await createRegion(fields)
      change((current) => [...current, region])
      return region
    },
    remove: async (id) => {
      await removeRegion(id)
      change((current) => current.filter((region) => region.id !== id))
    },
  }
}
