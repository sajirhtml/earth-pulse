import Link from '../nav/Link'
import { usePath } from '../nav/path'

/** Top bar, next to Air, Water and Land. */
export default function HomeButton() {
  const isOpen = usePath() === '/home'
  return (
    <div className="segments home-button">
      <Link to="/home" className="segment" aria-label="Home" aria-current={isOpen ? 'page' : undefined}>
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M12 3.2 3 10.9V20a1 1 0 0 0 1 1h5.2v-6.2h5.6V21H20a1 1 0 0 0 1-1v-9.1L12 3.2Z" />
        </svg>
        <span>Home</span>
      </Link>
    </div>
  )
}
