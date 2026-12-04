# Earth Pulse

Live Air, Water and Land tracking platform (CSE471 group project). Three members, one module each:

| Member | Module | Status |
|---|---|---|
| Member 1 | Air: live aircraft | Live map + mission-control UI built |
| Member 2 | Water: live ships | Not started |
| Member 3 | Land: own location, road traffic | Not started |

Requirements are in `Earth Pulse_ Live Air, Water and Land Tracking Platform cse471.docx.md`. The longer-term plan (server, Prisma, layer registry, git rules) is in `README.md`. Each member is graded on their own commits, so keep work inside your own module's files where possible.

## Run it

```sh
npm install
npm run dev      # http://localhost:5173
npm run lint
npm run build
```

There is no backend yet. In dev, Vite proxies `/api/aircraft` to OpenSky (`vite.config.js`). If OpenSky fails or rate-limits, the app falls back to 4 demo aircraft and shows "Live feed unavailable" in the top bar. A deployed build has no proxy, so it always shows demo traffic until a server route exists.

## Stack

- React 19 + Vite 8, plain JavaScript, plain CSS (no Tailwind yet, even though the doc lists Tailwind + DaisyUI)
- **MapLibre GL JS v5** with the **globe projection**: a 3D Earth when zoomed out, a flat map when zoomed in. This replaced Leaflet.
- Map tiles: Esri World Imagery (shown in grayscale) + Esri Dark Gray Reference overlay for borders and labels. No API key needed. Attribution is shown bottom-left.
- Fonts: Geist (UI text) and Geist Mono (numbers), from Google Fonts

## File map

```
src/
├── App.jsx                     # page layout + all app state (aircraft list, selection, feed status)
├── App.css                     # design tokens (:root) and all styles
├── lib/aircraft.js             # Air data: OpenSky parsing, fetch, formatters, alert rules, geo math
└── components/
    ├── GlobeMap.jsx            # the MapLibre globe: tiles, aircraft layers, selection label, heading line
    ├── TelemetryHud.jsx        # bottom-left: big lat/lon, speed/alt/heading chips, altitude legend
    ├── AlertCard.jsx           # right column: status alert (critical / watch / nominal) + "Show on globe"
    ├── GaugeCard.jsx           # right column: ring gauge, % of aircraft in view that are airborne
    └── AircraftDetails.jsx     # right column: selected aircraft data grid
```

### How data flows

1. `GlobeMap` fires `onBoundsChange(bounds, center)` 350ms after the map stops moving.
2. `App.refreshAircraft` calls `fetchAircraft(bounds)` (`lib/aircraft.js`). It aborts the previous request, clamps bounds to ±90/±180 (a zoomed-out globe can report wider), and parses OpenSky state vectors with `toAircraft`.
3. If the selected aircraft is gone from the new list, the one nearest the map centre is selected instead.
4. `App` passes `aircraft` and `selected` to `GlobeMap` and the panels. `deriveAlert()` picks the alert-card message.
5. `GlobeMap` exposes `flyTo(aircraft)` through a ref, which the alert card's button uses.

### Inside GlobeMap

- The map is created once in a `useEffect`. Data changes go through `source.setData()`, so the map is never recreated.
- Aircraft are a GeoJSON source drawn as a **symbol layer**. The plane icon is an SDF image, so `icon-color` can tint it by altitude band and `icon-rotate` turns it to its heading. A circle layer draws the halo under the selected plane.
- The selected plane gets an HTML `maplibregl.Marker` label (callsign + altitude) and a dashed `track` line projected about 10 minutes ahead (`projectedTrack`).
- On screens wider than 900px, `map.setPadding({ right: panel width })` keeps the globe centred in the space left of the side panel.
- On load the camera flies in from a wide view to Dhaka (`INITIAL_CENTER`, `INITIAL_ZOOM = 2.7`). This is skipped under `prefers-reduced-motion`.

### Alert rules (`deriveAlert`)

These run in priority order:
1. Any aircraft in view squawking 7500 / 7600 / 7700 → **Critical** (red)
2. Selected aircraft below 3 km and descending faster than 10 m/s → **Watch** (amber)
3. Selected aircraft on the ground → **On ground**
4. Otherwise → **Nominal**, cruising summary

## Design system

The look is modelled on the Dribbble shot "Geospatial Intelligence Dashboard / Mission Control UI": dark teal, glassy panels, big monospace readouts. Tokens are in `App.css` `:root`. Reuse them instead of new hex values:

| Token | Value | Use |
|---|---|---|
| `--bg` | `#0b1112` | page background |
| `--panel` | `rgba(22,32,34,.72)` + `backdrop-filter: blur(14px)` | cards, chips |
| `--line` / `--line-strong` | teal hairlines at 14% / 26% | borders, dividers |
| `--accent` | `#6fc2c9` | primary teal |
| `--warning` | `#d9a35f` | amber, "Watch" |
| `--critical` | `#e2685c` | emergencies only |
| `--sans` / `--mono` | Geist / Geist Mono | text / numbers |

Altitude band colours (in `ALTITUDE_BANDS`): low `#d9a35f`, mid `#6fc2c9`, high `#cfe3e4`.

Conventions: sentence-case labels (no ALL-CAPS eyebrows), cards use the `.card` class (14px radius), small tags use `.chip` (6px radius), numbers use `--mono` with `tabular-nums`. Use `:focus-visible` teal outlines. Motion only in response to the user, except the single fly-in on load.

Layout: the globe fills the screen. The top bar, HUD (bottom-left) and side panel (right, 372px) float over it. Below 900px the globe is 62vh on top and the cards stack underneath.

## Adding the Water or Land module

There is no layer registry or Air/Water/Land toggle yet. That shared shell is planned in `README.md` ("Layer registry") and is team work. Until it exists, keep your module self-contained like this:

1. **Data:** create `src/lib/<module>.js` (e.g. `ships.js`) with your fetch, parsing and formatters, following `lib/aircraft.js`. For a live API, add a proxy entry in `vite.config.js` under `/api/<module>/...`.
2. **Map drawing:** in `GlobeMap.jsx`, add your own GeoJSON source and layers in the `load` handler with ids prefixed by your module (`ships`, `ships-halo`), and a `setData` effect for your data. Keep your additions in one clearly commented block so merges stay clean. For coloured, rotated icons, copy the `planeImage()` SDF approach. For a location dot with an accuracy circle, use a `circle` layer.
3. **Panels:** add your own components in `src/components/` (e.g. `ShipDetails.jsx`). Build them from `.card`, `.chip` and `.data-grid` so they match.
4. **State:** add your state next to the aircraft state in `App.jsx`, with your own selection id. Don't reuse `selectedId`.
5. Run `npm run lint` and `npm run build` before you push.

Because of steps 2 and 4, everyone still touches `GlobeMap.jsx` and `App.jsx`. The layer registry is what removes that, so build it before the Water and Land work gets big.

## History

- **Initial commit:** Vite + React app with a Leaflet/OpenStreetMap map, OpenSky aircraft via the Vite proxy, demo fallback, and a detail sidebar.
- **Mission-control UI restyle:**
  - Switched Leaflet → MapLibre globe and restyled the whole UI to the dark teal design.
  - Split the single `App.jsx` into `lib/aircraft.js` + 5 components.
  - Added the HUD, alert card, airborne gauge and the projected heading line.
  - **Fixed an OpenSky parsing bug:** fields after `true_track` were read one position off, so altitude showed the squawk code when a plane was squawking. `toAircraft` now uses the correct indices (11 vertical_rate, 13 geo_altitude, 14 squawk) and also reads `last_contact`.
  - Demo aircraft now use ICAO-style callsigns, and QTR638 descends fast so the "Watch" alert can be demoed without live data.
  - Doc tech stack line updated from Leaflet to MapLibre.
  - Checked in headless Chrome at desktop (1440px) and phone (390px) widths, with live OpenSky data and with the feed blocked.

## Known gaps

- No backend, auth, database or Socket.IO yet (all planned in `README.md`).
- No layer registry / Air-Water-Land toggle yet.
- The production bundle is ~1.3 MB, mostly MapLibre. Vite warns about chunk size; that's harmless.
- Planes on the WebGL map can't be selected by keyboard.
- OpenSky anonymous access is rate-limited. The zoomed-out globe asks for the whole visible hemisphere (~9,000 aircraft) per refresh.

## Git rules for this repo

- Commit under your own GitHub account. Don't add AI co-author trailers (`Co-Authored-By: Claude…`) or any other AI attribution to commits or PRs.
- Branch names like `air/watchlist`, `water/live-map`, `land/location`. Keep `main` working.
