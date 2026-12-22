import { prefersReducedMotion } from '../../shared/map/mapContext'

/** On phones the globe is above the panel, so scroll up to bring it into view. */
export function showGlobeOnPhones({ smooth = false } = {}) {
  if (!window.matchMedia('(max-width: 900px)').matches) return
  window.scrollTo({ top: 0, behavior: smooth && !prefersReducedMotion() ? 'smooth' : 'auto' })
}
