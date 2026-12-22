import AdminCard from '../admin/AdminCard'
import { useAuth } from '../auth/authContext'
import LoginPrompt from '../auth/LoginPrompt'
import LayerErrorBoundary from '../layers/LayerErrorBoundary'
import { LAYERS } from '../layers/registry'
import { statusName } from '../layers/status'
import Page from '../nav/Page'
import NotificationList from '../notifications/NotificationList'
import './home.css'

/** How one module is doing. `status` is what it reported last; there is none while it's off. */
function ModuleTile({ layer, isOn, status, onShow }) {
  const feed = statusName(status)
  return (
    <button type="button" className={`card module-tile${isOn ? ' is-on' : ''}`} onClick={() => onShow(layer.id)}>
      <span className="module-name">
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d={layer.iconPath} fillRule="evenodd" /></svg>
        {layer.label}
        {feed && <span className="chip"><i className={`layer-dot is-${status.state}`} />{feed}</span>}
      </span>
      <strong>{status?.summary || (isOn ? 'On' : 'Off')}</strong>
      <span className="module-note">
        <span>{status?.message || layer.description}</span>
        <span className="module-action">{isOn ? 'Show on the map' : 'Turn on'}</span>
      </span>
    </button>
  )
}

/**
 * /home: how every module is doing and, once you're logged in, your own things from all of them.
 * App.jsx hands over what it knows about the modules. onShow(id, target) shows one on the map.
 */
export default function HomePage({ activeIds, statuses, onShow, onOpenNotification }) {
  const { user } = useAuth()
  return (
    <Page title="Home">
      <div className="home-tiles">
        {LAYERS.map((layer) => (
          <ModuleTile
            key={layer.id}
            layer={layer}
            isOn={activeIds.includes(layer.id)}
            status={statuses[layer.id]}
            onShow={onShow}
          />
        ))}
      </div>
      {user ? (
        // The key starts afresh when someone else logs in from another tab.
        <div key={user.id} className="home-columns">
          <div className="home-modules">
            {LAYERS.filter((layer) => layer.Dashboard).map((layer) => (
              <LayerErrorBoundary key={layer.id} what={`${layer.label} part of this page`}>
                <layer.Dashboard onOpen={(target) => onShow(layer.id, target)} />
              </LayerErrorBoundary>
            ))}
          </div>
          <div className="page-column">
            {user.role === 'ADMIN' && <AdminCard />}
            <article className="card">
              <h3 className="card-title">Latest notifications</h3>
              <NotificationList limit={5} onOpen={onOpenNotification} />
            </article>
          </div>
        </div>
      ) : (
        <LoginPrompt>Log in to see your saved aircraft, your areas and your notifications here.</LoginPrompt>
      )}
    </Page>
  )
}
