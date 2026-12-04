// Land layer (Member 3): your live location and road traffic.
//
// This component is mounted while the Land toggle is on and unmounted when it's off.
// Whatever it returns appears in the right-hand side panel. See CLAUDE.md ("Adding your module")
// and src/features/air/ for a complete working example.
//
// Tools available to you:
//   useMap(), useViewport(), flyTo()                 from '../../shared/map/mapContext'
//   useGeoJsonSource(), useMapLayer(), useMapClick(),
//   useMapImage(), sdfIcon(), EMPTY_COLLECTION       from '../../shared/map/mapHooks'
//   <MapLabel lngLat={[lng, lat]}>                   from '../../shared/map/MapLabel'
//   useSelection(), useReportStatus()                from '../../shared/layers/layerContext'
//   <Hud>                                            from '../../shared/layers/Hud'
// Prefix every map id with 'land-' so it never clashes with another layer.

export default function LandLayer() {
  return (
    <article className="card">
      <h2 className="card-title">Location and traffic</h2>
      <p className="card-note">No location or traffic data yet. This layer is still being built.</p>
    </article>
  )
}
