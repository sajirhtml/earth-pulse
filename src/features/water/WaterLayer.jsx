// Water layer (Member 2): live ship positions.
//
// This component is mounted while the Water toggle is on and unmounted when it's off.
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
// Prefix every map id with 'water-' so it never clashes with another layer.

export default function WaterLayer() {
  return (
    <article className="card">
      <h2 className="card-title">Ships</h2>
      <p className="card-note">No ship data yet. This layer is still being built.</p>
    </article>
  )
}
