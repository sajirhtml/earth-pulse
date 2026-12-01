1. Development plan

Phase 0: Team contract (first, ~1 day, all three members)
Agree on these before anyone writes feature code:

The repo layout (below).
The “layer” interface: every layer (Air, Water, Land) plugs into the shared map the same way.
Naming: API routes /api/air/*, socket events air:*, DB tables/models prefixed Air*.
Branch and PR rules.

Phase 1: Live aircraft map (Module 1)

Backend: a poller service fetches aircraft states from a free ADS-B source and caches them in memory. Don’t call the upstream API once per user. Poll per region and serve everyone from the cache.
Pick the data source early. OpenSky Network and community ADS-B feeds (e.g. adsb.lol, airplanes.live) are the usual free options. Check current rate limits and auth requirements, since they change.
Frontend: Leaflet layer with rotated icons (heading), colored by altitude band, and a click popup with callsign, ICAO24, altitude, speed, heading and squawk. Refresh on map move or zoom (debounced) using the visible bounding box.

Phase 2: Search and follow (Module 2)

Search by callsign or ICAO24 comes straight from live data. Registration is not in most live feeds, so you’ll need a static aircraft database (e.g. OpenSky’s aircraft CSV) loaded into Postgres.
Follow mode: the map centers on the aircraft and keeps an in-memory trail, with a detail panel for vertical rate, country and last update.

Phase 3: Watchlist CRUD (Module 3, feature 1)

AirWatchlist table (user, icao24, nickname, notes, tags). Add edit and delete, and highlight watched aircraft on the map with an airborne/on-ground flag.

Phase 4: History, replay and charts (Module 3, feature 2)

A scheduled job stores positions only for watched aircraft (every 30–60 s) in an AirPositionHistory table. Storing all traffic will blow up your database.
Replay slider for trails, plus charts (Recharts or Chart.js) for aircraft count in a region and altitude distribution.
Notifications when a watched aircraft goes from inactive to active, sent through the shared Socket.IO channel and notification center.

Phase 5: Polish
Loading and error states, mobile layout, and seed data and a demo script for the presentation.

2. Local project folder

One monorepo, with feature folders so each member mostly touches their own:

earth-pulse/
├── client/
│   └── src/
│       ├── app/                 # routing, providers (shared)
│       ├── shared/
│       │   ├── map/             # MapShell, layer registry, toggle (shared)
│       │   ├── components/      # navbar, notification center (shared)
│       │   └── lib/             # api client, socket client
│       └── features/
│           ├── air/             # YOURS
│           │   ├── layer.ts     # registers the Air layer
│           │   ├── components/  # AircraftMarker, DetailPanel, Watchlist, Charts
│           │   ├── hooks/       # useAircraft, useFollow
│           │   └── api.ts
│           ├── water/
│           └── land/
├── server/
│   ├── prisma/schema.prisma
│   └── src/
│       ├── app.ts, socket.ts
│       ├── shared/              # auth, middleware, notifications
│       └── features/
│           ├── air/             # routes, controller, poller, history job
│           ├── water/
│           └── land/
├── .env.example
└── README.md
3. Making collaboration painless
Layer registry. The shared map shell exposes something like registerLayer({ id, label, Layer, SidePanel }). Your air/layer.ts registers itself, so you never edit the Water or Land code and they never edit yours.
Prisma schema is the main conflict hotspot. Everyone edits one schema.prisma. Prefix models (Air…, Water…, Land…), make small PRs that change the schema, merge them quickly, and have teammates pull before creating migrations. Never edit an already-merged migration.
Namespaced everything. air:update socket events, /api/air/... routes, and your own folder in client and server.
Shared code changes go through a small PR that all three review (auth, map shell, notifications).
Git: main stays deployable, with branches like air/live-map and air/watchlist, and small commits. Since the course wants per-member commit history, commit under your own account, often.