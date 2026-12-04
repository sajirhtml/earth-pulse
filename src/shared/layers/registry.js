// Every module the map can show. Order here = order of the toggle buttons and side-panel sections.
// Each module lives in src/features/<id>/ and describes itself in its layer.js.
import air from '../../features/air/layer'
import water from '../../features/water/layer'
import land from '../../features/land/layer'

export const LAYERS = [air, water, land]
