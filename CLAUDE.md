# Earth Pulse

Live Air, Water and Land tracking platform (CSE471 group project). Three members, one module each:

| Member | Module | Status |
|---|---|---|
| All | Shared: globe, accounts and roles, admin pages, notifications, live channel, home page | Built |
| Member 1 | Air: live aircraft | Modules 1 to 3 built |
| Member 2 | Water: live ships | Modules 1 to 3 built (live map with ships from Open Waters, search and follow, zones with charts and a crossing log, watchlist and notifications) |
| Member 3 | Land: own location, road traffic | Modules 1 to 3 built (location, address, follow mode, road traffic and incidents, saved places, trips and location sharing) |

Requirements are in `Earth Pulse_ Live Air, Water and Land Tracking Platform cse471.docx.md`. The longer-term plan is in `docs/team-plan.md`, and `docs/live-edit-guide.md` explains the backend file by file. Each member is graded on their own commits, so keep work inside your own module's files where possible.

## Run it

Start MySQL in the XAMPP Control Panel, then use two terminals.

```sh
# first time only
npm install
cd server
npm install
cp .env.example .env     # then fill it in
npx prisma migrate dev   # creates the earth_pulse database
npx prisma db seed       # creates the admin account

# terminal 1, in server/
npm run dev      # API on http://localhost:3000
npm test         # needs MySQL running; uses its own database, earth_pulse_test

# terminal 2, in the project root
npm run dev      # http://localhost:5173
npm run lint
npm test
npm run build
```

In development, Vite sends everything under `/api` to the Express server (`vite.config.js`). When deployed, Express serves the built app and the API from one address. `render.yaml` has Render's settings, and `docs/deploy.md` the steps.

Aircraft come from `GET /api/air/aircraft`: the server asks adsb.fi first and adsb.lol second (free, no key) and reuses each answer for 15 s. Each answer is also saved in the `AirSnapshot` table; if both feeds fail, the server sends the saved planes for that area instead (see "Saved snapshots"). If there are none, or the server is off, the app keeps the last aircraft (4 demo aircraft at first) and shows "Live air feed unavailable" in the top bar.

`GET /api/air/snapshot?lat&lon&radius` returns the last positions saved for an area (table `AirSnapshot`) without asking the feeds, or 404 if nothing under a day old is saved.

## Stack

- React 19 + Vite 8, plain JavaScript, plain CSS (no Tailwind)
- **MapLibre GL JS v5** with the **globe projection**: a 3D Earth when zoomed out, a flat map when zoomed in. This replaced Leaflet.
- Map tiles: Esri World Imagery (shown in grayscale) + Esri Dark Gray Reference overlay for borders and labels. No API key needed. Attribution is shown bottom-left.
- Fonts: Geist (UI text) and Geist Mono (numbers), from Google Fonts
- Server: Express 5 + Prisma 6 (stay on 6; 7 is not set up for XAMPP) + MySQL. XAMPP's MariaDB locally, TiDB Cloud online
- Login: bcryptjs password hashes, a signed token (JWT) in an httpOnly cookie
- Live updates: Socket.IO, on the same address as the API

## File map

```
server/
├── prisma/schema.prisma            # the database tables; prefix yours Air, Water or Land
├── test/                           # node:test, run with npm test
└── src/
    ├── app.js, index.js, db.js
    ├── shared/                     # login, accounts, admin pages, reports, notifications, live channel (each has a section below)
    └── features/                   # air/ (live aircraft; feeds.js asks the feeds, input.js checks requests), water/ (live ships, search, a ship's track), land/ (the address of a place, road traffic, incidents)

src/
├── App.jsx                         # the shell: top bar + layer toggle, globe, HUD slot, side panel, open page
├── App.css                         # design tokens (:root), shell styles and shared classes
├── shared/                         # team code: change it through a PR all three review
│   ├── api.js                      # call('GET', '/api/…'): a request to our server, with readable errors
│   ├── auth/                       # useAuth(), the log in form, the menu under your name
│   ├── home/                       # the /home page and its button in the top bar
│   ├── account/                    # the /account page
│   ├── admin/                      # the /admin pages: accounts, problem reports, announcements
│   ├── reports/                    # the "Report a problem" form, and your own reports on the account page
│   ├── nav/                        # pages over the globe: pages.js lists them; Page, Link, go()
│   ├── ui/                         # Dialog, ConfirmDialog, Menu, Pager, Rolling (digits that turn), useSubmit() for forms, useNotice() for short messages, useCursorLight()
│   ├── time.js                     # whenLabel() ("Yesterday 23:00") and dateLabel() ("7 Dec 2026")
│   ├── live/                       # useLive(event, handler): the server says something changed; useLiveData() loads it again
│   ├── notifications/              # the bell with its list, and the pop-up over the globe
│   ├── map/
│   │   ├── GlobeMap.jsx            # the base globe (imagery, atmosphere, camera). Draws no data.
│   │   ├── orbit.js                # the camera's big moves: the opening, up to orbit behind a page, back down
│   │   ├── space.js                # behind the globe: stars, light on its edge, the compass ring
│   │   ├── mapContext.js           # useMap(), useViewport(), flyTo(), restingPadding()
│   │   ├── mapHooks.js             # useGeoJsonSource, useMapLayer, useMapClick, useMapImage, sdfIcon
│   │   ├── distances.js            # for sdfIcon: how far each pixel is from an icon's outline
│   │   ├── useMarker.js            # an element pinned to a point on the globe; the two below use it
│   │   ├── MapLabel.jsx            # pill pinned to a point on the globe
│   │   └── TargetLock.jsx          # brackets around the selected thing
│   └── layers/
│       ├── registry.js             # the list of modules (Air, Water, Land)
│       ├── layerContext.js         # useSelection(), useReportStatus(), useOpenRequest()
│       ├── status.js               # what each feed status is called ("Live data", "Not live")
│       ├── Hud.jsx                 # put content in the bottom-left readout
│       ├── LayerToggle.jsx         # the Air / Water / Land buttons
│       └── LayerErrorBoundary.jsx  # a part that crashes shows an error card instead of a blank page
└── features/                       # one folder per member; only you edit yours
    ├── air/                        # Member 1: working, use it as the reference
    │   ├── layer.js                # id, label, icon, defaultOn, Component, Dashboard
    │   ├── AirLayer.jsx            # state + fetching + side-panel cards
    │   ├── AirDashboard.jsx        # Air's cards on the home page
    │   ├── AircraftMap.jsx         # what Air draws on the globe
    │   ├── aircraft.js             # fetching from our API + ADS-B parsing, formatters, alert rules, geo math
    │   ├── useFollow.js            # following one aircraft: polling, trail, camera
    │   ├── glide.js, useGlide.js   # planes fly on between two reports: the maths, and when to redraw
    │   ├── useWatchlist.js, watchlist.js, watchlistApi.js
    │   ├── history.js              # recorded positions -> flights to replay
    │   ├── time.js                 # clock, day and time-range labels
    │   ├── showGlobeOnPhones.js    # scrolls up to the globe on phones
    │   ├── traffic.js              # traffic counts -> chart bars
    │   ├── useRegions.js, regionsApi.js
    │   ├── search.js, trail.js, countries.js
    │   ├── air.css
    │   └── components/             # AlertCard, GaugeCard, AircraftDetails, TelemetryHud, FlightSearch, FollowCard, FollowBanner, WatchlistCard, WatchedButton, WatchDialog, FlightReplay, TrafficCard, TrafficChart
    ├── water/                      # Member 2: live ships, search and follow (WaterLayer.jsx), zones and their charts (WaterZones.jsx, WaterZoneActivity.jsx), the watchlist (WaterWatchlist.jsx), the home page cards (WaterDashboard.jsx)
    └── land/                       # Member 3: your location, its address and follow mode, road traffic and incidents (LandLayer.jsx and its hooks), saved places, routes, trips and share links (components/Module3Card.jsx)
```

### How the shell works

- `App.jsx` keeps the shared state: which layers are on (any combination; not remembered between visits, so the app always opens with the `defaultOn` layers), the one selected item across all layers (`{ layer, id }`), each layer's feed status, the map and the viewport.
- For each layer that's switched on, it renders `<layer.Component />` inside that layer's own section of the side panel. **Whatever your component returns appears in the side panel.**
- Turning a layer off unmounts its component. Everything it added with the map hooks is removed automatically, and if it owned the selection, the selection is cleared.
- `GlobeMap` hands the map over only after it has loaded, so layers can add sources straight away. It reports `{ bounds, center }` 350ms after each move, which layers read with `useViewport()`. The first report is what the landing is going to show, so data is there before the camera is.
- The app opens with the whole Earth and lands on Bangladesh. Until 1.8 s after the map has loaded, or until someone moves it, the cards and the readout are "stowed": `.map-view.is-stowed` in `App.css` hides everything over the globe. They come back one by one. An open page stows them too.
- Each toggle button shows a status dot from `useReportStatus` (teal live, amber not live: demo or saved data, pulsing while loading, red error). A `message` shows as a notice in the top bar, and a `summary` such as "49 aircraft in view" on the home page.

### Pages

- `/` is the map. A page opens over it at an address of its own, such as `/account`, so refresh, links and the back button work. The globe keeps running underneath, but can't be clicked or reached with Tab.
- To add one: write a component that returns `<Page title="…">…</Page>` and add its path to `shared/nav/pages.js`. Open it with `<Link to="/…">` or `go('/…')`.
- Opening a page lifts the camera to orbit, and closing it comes back to the same place (`orbit.js`, tested in `orbit.test.js`). Both flights start slowly, because a page needs a moment to appear. They change the zoom, tilt and padding but not the centre, so following goes on underneath. Meanwhile views aren't reported, so layers keep the area they had. Up to 900px wide, and with reduced motion, the globe stays where it is and the dark layer is darker.
- The camera's padding is the part of the globe under the side panel. A flight that is cut short can leave it halfway; `GlobeMap` puts it right once the map stands still. Use the shared `flyTo()`, which takes it along.
- On a page, pressing Air, Water or Land returns to the map with that module on.

### Home page

- `/home` opens from the button next to Air, Water and Land. It has a tile for each module, and once you're logged in, your own things from all of them. Visitors see the tiles and a log in button.
- A tile shows what the module last reported with `useReportStatus`: its status, its `summary` ("On" if it doesn't give one) and its `message`. `App.jsx` keeps those reports and hands them to the page. Pressing a tile turns the module on and shows the map.
- The cards underneath come from the modules themselves: `Dashboard` in `layer.js` is a component that gets `onOpen(target)`. Calling that opens the map with the module on and hands it the `target`, exactly like pressing a notification (`useOpenRequest`). Air's is `AirDashboard.jsx`.
- A `Dashboard` shows while its module is off too, and sits outside the map. So it loads its own data and can't use `useMap`, `useViewport`, `useSelection` or `useReportStatus`. If it crashes, only that part of the page shows an error.
- Admins also see open problem reports and how many accounts there are, from `GET /api/admin/stats`.

### Accounts

- There are two kinds of users, `USER` and `ADMIN`. Signing up always makes a `USER`.
- The login cookie holds a signed token with the user's id and `sessionVersion`. Raising `User.sessionVersion` ends every login that account has, because the version in older tokens no longer matches. Changing the password and "Log out other devices" do that, then give this browser a new cookie.
- `requireLogin` reads the account on every request, so a suspension, a new role or a deleted account counts at once.
- `User.suspendedAt` blocks an account. `User.temporaryPasswordUntil` marks a temporary password: until the person chooses their own, only `/api/auth/me`, log out and `PUT /api/account/password` work.
- Wrong passwords are limited to 5 for one account from one address, and 50 for one account from anywhere, per 15 minutes (`passwordCheck.js`). Tries are counted for the password as it is now, so a new password starts with new tries.
- There is always at least one admin. Anything that could remove one runs inside `withAdminLock` (`adminLock.js`), which locks the admin rows, so two admins leaving at the same moment can't leave none.
- A wrong current password answers 403. 401 always means "your login has ended": the app then asks `/api/auth/me` and shows why.
- `publicUser` in `session.js` lists the fields of an account that the browser gets.
- In the app, `shared/auth/session.js` decides what each answer from the server does to the login (tested in `session.test.js`). A server that is down or restarting never logs anyone out.
- `npx prisma db seed` creates the admin from `.env` only if there is no admin yet. To restore that account when its password is lost, run `npm run admin:reset` in `server/`, or set `ADMIN_RESET=true` for one deployment.
- After pulling this, run `npx prisma migrate dev` in `server/` (with the server stopped).

### Live channel

- The server only ever sends the name of what changed, such as `notifications`. The page then fetches it from the normal address. So a missed message loses nothing, and the `/api` routes alone decide who may see what.
- On the server (`server/src/shared/live.js`): `sendToUser(userId, event)`, `sendToAdmins(event)`, `onlineUserIds()` and `recheckUser(userId)`. In the app: `useLive(event, handler)`, which also runs the handler after every connection, in case something was missed before it.
- `useLiveData(load, event)` does the usual job in one line: it runs `load()`, runs it again when `event` arrives and every 30 s, and keeps the old data if a request fails.
- Call `recheckUser` after changing an account's role, password or access. It closes that person's connections. Their pages then ask `/api/auth/me` and connect again, so the change shows within about a second.
- Only people who are logged in are connected. A command such as `npm run demo:notify` runs outside the server and can't send live messages, so the app also asks for notifications every 30 s.

### Notifications

- Table `Notification` serves every module. `title` and `body` are what it says, `module` and `target` what pressing it opens. They're kept 7 days. Routes: `GET /api/notifications` and `POST /api/notifications/read`.
- To send one, on the server: `await notify([userId], { module: 'water', title: 'EVER GIVEN has arrived', body: 'Port of Suez', target: mmsi })` (`server/src/shared/notifications.js`). It never throws. `removeNotifications(userId, module, target)` takes them back when what they were about is deleted.
- To answer one, in your layer: `useOpenRequest((target, signal) => …)` from `layerContext.js`. Pressing a notification turns its module on and hands it the `target`. Without a module, `target` can be one of our pages, such as `/account`. Without either, pressing it only marks it as read.
- The pop-up shows the newest unread one from the last 10 minutes, on the map only. The bell lists the newest 50.
- After pulling this, run `npm install` in both folders and `npx prisma migrate dev` in `server/` (with the server stopped).

### Admin pages

- `/admin` (accounts), `/admin/reports` and `/admin/announcements` are one component, `shared/admin/AdminPage.jsx`, so the counts on top stay put while you switch. Anyone else who opens them gets a message, but what keeps them out is the server: `adminRoutes.js` puts `requireLogin` and `requireAdmin` before every address.
- Every change to someone's account goes through `changeAccount` (`adminController.js`). Inside `withAdminLock` it checks that the person making the change is still an admin and that it isn't their own account. All an admin can do to another admin is take away their admin rights. Once it's saved, `recheckUser` makes the person's open pages follow within about a second.
- `actions.js` lists what the Manage dialog offers for an account (tested in `actions.test.js`). The server has the same rules, and decides.
- Admins see how many things someone has saved, never what they are. To count a table of yours too, add a line to `SAVED` in `adminController.js`, such as `waterZones: 'Zones'` (the name of the list on `User` in `schema.prisma`).
- A temporary password is shown once, to the admin who made it, and works for 24 hours. The database only has its hash.

### Problem reports and announcements

- Table `Report`: a topic, what someone wrote (up to 1,000 characters) and an admin's answer. Five open ones per person. Routes: `GET/POST /api/reports` for your own, and for admins `GET /api/admin/reports` and `POST /api/admin/reports/:id/close`. A report closes once: if two admins answer at the same moment, the first answer stays and the second admin is told.
- Table `Announcement`: sending one gives everyone who isn't suspended a `Notification` with its `announcementId`. Deleting it deletes those too, so it disappears from everyone's bell.
- Admins get a notification for each new report, and the sender gets one when it's answered. Live events: `users`, `reports` and `announcements`.
- After pulling this, run `npx prisma migrate dev` in `server/` (with the server stopped).

### The Air layer, as the example

1. `AirLayer` fetches the circle around the view centre (`viewQuery`, capped at 250 nm, the feeds' limit) whenever `useViewport()` changes, then refreshes every 15 s while the tab is visible. A view the last answer already covers (`queryCovers`) reuses it until it is 15 s old. Requests are at least 2 s apart, and the effect's cleanup cancels the pending or running request.
2. On failure it keeps the last aircraft (4 demo aircraft at first) and reports `state: 'demo'` with a message.
3. It auto-selects when nothing is selected, or when its own selection left the view (the aircraft nearest the map centre). It never takes the selection from another layer. It uses `autoSelect`, which does nothing if the selection has changed since the last render: an answer that arrives just after you press Follow can't undo it.
4. `AircraftMap` draws with the map hooks: the SDF plane icon tinted by altitude band and rotated by heading, a dashed line about 10 minutes ahead (`projectedTrack`), and for the selected plane a `TargetLock` and a `MapLabel` with callsign and altitude. The last two have the ICAO address in their `key`, so they lock on and open again for each plane.
5. While Air owns the selection, `AircraftMap` also fills the HUD (`<Hud><TelemetryHud/></Hud>`), because its coordinates move along with the plane.

### Between two reports

- Planes don't wait for the next answer: `useGlide` returns the same aircraft, each where it should be by now. That is its last report, moved along its heading at its speed, for a minute at most (`glide.js`, tested in `glide.test.js`). Measured on live traffic, that is typically 25 to 40 m off after 15 s.
- When the next report comes in, a plane closes the gap in 1.5 s. New planes, and ones more than 20 km away, are there at once. Planes on the ground, demo traffic and saved positions stay where they were reported (`live` is false or missing), and with reduced motion so does everything else.
- It redraws when the fastest plane has moved half a pixel: every 1.6 s at the zoom the app lands on, about every 0.3 s while following, 20 times a second at most.
- Only the map and the HUD show these estimates. The cards, the alerts and what's saved use the reported positions, and both aircraft cards say so (`estimateNote`). Screen readers get the reported position too (`spoken` in `Rolling`).
- The server repeats an answer for up to 15 s, and says how old it is in the `X-Answer-Age` header (milliseconds, `reply` in `controller.js`). The app counts "seen 2 seconds ago" from then. `readAnswer` in `aircraft.js` also recognises an answer it has had before by its text and gives back the same aircraft with their first times (`answers.test.js`). Otherwise old positions would look new and planes would fly backwards.

### Saved snapshots (the live map's database part)

- Table `AirSnapshot`: one row per area (the rounded circle from `sharedCircle`), holding the last answer the feeds gave: which feed, the aircraft as JSON (trimmed to the fields `toAircraft` reads, about 230 bytes a plane, to stay under MariaDB's 1 MB query limit) and `fetchedAt`. Each fresh answer overwrites its area's row (`server/src/features/air/snapshots.js`).
- When both feeds fail, `getAircraft` sends the snapshot under a day old whose centre is closest to the view's centre, if that centre is inside the view's circle, with `stale: true` and `fetchedAt`. Each plane's `seen` is aged by the snapshot's age, so "last contact" stays true. No match means 502, as before.
- The app shows those planes with an amber dot and "Live air feed unavailable, showing positions from 6 min ago" (`savedPositionsMessage`), and tries the feeds again on the next refresh.
- The recorder's once-a-minute round deletes snapshots older than a day. They also survive a server restart, which the 15 s memory cache doesn't.
- To show it: look at an area with the normal server, stop it, run `npm run demo:feeds-down` in `server/` (the server with adsb.fi and adsb.lol switched off) and reload the page. The saved rows can be seen in phpMyAdmin, table `AirSnapshot`.
- After pulling this, run `npx prisma migrate dev` in `server/` (with the server stopped).

### Search and follow

- `FlightSearch` matches part of a callsign, ICAO address or registration against the aircraft loaded for the view (`search.js`), and after a typing pause also calls `GET /api/air/search?q=…`, which finds a **complete** code anywhere in the world. The feeds can't do partial matches worldwide.
- `useFollow` polls `GET /api/air/aircraft/:hex` every 5 s, keeps a 10-minute trail (`trail.js`) and keeps the map centred: with each report the camera moves to where the aircraft will be a second later. The trail fades out towards its oldest end (`line-gradient`) and runs on to where the plane is drawn. Stop, dragging the map, or selecting something else ends it. While following, `AirLayer` never auto-selects another aircraft.
- The feeds don't give the country of registration; `countries.js` works it out from the ICAO address.
- Tests: `node --test "src/features/air/*.test.js"` from the project root.
- Recent searches: logged in, the flights picked from the search box are kept in `AirRecentSearch` (newest 3 per user) through `GET/POST/DELETE /api/air/searches` and `DELETE /api/air/searches/:id`, all behind `requireLogin` (`server/src/features/air/searchesController.js`). Logged out, `useRecentSearches` keeps them in `localStorage`. After pulling this, run `npx prisma migrate dev` in `server/` (with the server stopped).

### Watchlist

- Table `AirWatchlist` (one row per user and ICAO address). Routes under `/api/air/watchlist`, all behind `requireLogin`, and every query includes `userId` (`server/src/features/air/watchlistController.js`). Up to 100 aircraft per user.
- `GET /api/air/watchlist/live` asks the feed about all of the user's aircraft in one request; the client polls it every 30 s. One that isn't broadcasting is missing from the answer.
- On the client, `useWatchlist` holds the list and live positions. Saved aircraft get a white ring on the map and are drawn even when outside the view. The gauge and alert cards still count only the area.
- After pulling this, run `npx prisma migrate dev` in `server/` (with the server stopped).

### Position history

- `server/src/features/air/recorder.js` runs once a minute (started in `server/src/index.js`): it asks the feeds about every watched aircraft and saves positions to `AirPosition`, deleting ones older than 7 days. Rows belong to the aircraft, not a user. It only records while the server is running.
- `GET /api/air/watchlist/:id/history` returns them for one of your own entries.
- On the client, `history.js` splits them into flights (a gap over 10 minutes starts a new one) and `FlightReplay` draws and plays them.
- After pulling this, run `npx prisma migrate dev` in `server/` (with the server stopped).

### Air traffic charts

- A user saves up to 5 areas (table `AirRegion`): "Track this area" takes the circle around the view, rounded the same way as live requests. Routes under `/api/air/regions`, all behind `requireLogin`.
- `server/src/features/air/sampler.js` counts the planes in the air in each area every 5 minutes, split into the three altitude bands, into `AirTrafficSample` (kept 7 days). It runs inside the recorder's once-a-minute round. A failed request stores nothing, so the chart shows a gap.
- On the client, `traffic.js` averages the counts into hourly bars (24 hours) or 6-hour bars (7 days), and `TrafficChart` draws them as stacked bars in SVG, no chart library.
- After pulling this, run `npx prisma migrate dev` in `server/` (with the server stopped).

### When a watched aircraft becomes active

- "Active" means an aircraft starts broadcasting after at least 20 minutes of silence, in the air or on the ground. `server/src/features/air/notifier.js` checks this during the recorder's once-a-minute round, without extra requests to the feeds.
- It keeps what it last heard in memory, and silence only counts while it was checking. So after the server starts, or after 5 minutes without a successful check, nothing can become active for 20 minutes.
- Everyone who watches it gets a notification (see "Notifications"). Pressing it asks where the aircraft is now and follows it, or says that it isn't broadcasting. Removing the aircraft from the watchlist removes its notifications.
- To show one without waiting for a real aircraft, run `npm run demo:notify` in `server/`. It uses the aircraft saved most recently (or add `-- email` to pick whose), and shows in the app within 30 seconds.

### Alert rules (`deriveAlert` in `features/air/aircraft.js`)

These run in priority order:
1. Any aircraft in view squawking 7500 / 7600 / 7700 → **Critical** (red)
2. Selected aircraft below 3 km and descending faster than 10 m/s → **Watch** (amber)
3. Selected aircraft on the ground → **On ground**
4. Otherwise → **Nominal**: climbing, descending or cruising, or just "flying" if it sends no vertical rate. Below 2.5 m/s up or down counts as cruising, because level planes report small changes all the time (tested in `alert.test.js`)

## Design system

The look is modelled on the Dribbble shot "Geospatial Intelligence Dashboard / Mission Control UI": dark teal, glassy panels, big monospace readouts. Tokens are in `App.css` `:root`. Reuse them instead of new hex values:

| Token | Value | Use |
|---|---|---|
| `--bg` | `#0b1112` | page background |
| `--glass-fill` / `--glass-sheen` / `--glass-rim` / `--glass-blur` / `--glass-shadow` | liquid glass recipe (see below) | every card, button and pill |
| `--line` / `--line-strong` | teal hairlines at 14% / 26% | borders, dividers |
| `--accent` | `#6fc2c9` | primary teal |
| `--warning` | `#d9a35f` | amber, "Watch" |
| `--critical` | `#e2685c` | emergencies only |
| `--sans` / `--mono` | Geist / Geist Mono | text / numbers |

Altitude band colours (in `ALTITUDE_BANDS`): low `#d9a35f`, mid `#6fc2c9`, high `#cfe3e4`.

**Liquid glass.** Every card, button and floating pill shares one recipe in `App.css`: a thin tinted fill over `backdrop-filter: blur(22px) saturate(170%)`, a diagonal sheen, a light-catching rim drawn by `::before` (a gradient border cut out with a mask), and a soft drop shadow. `.card`, `.ghost-button`, `.layer-toggle`, `.feed-pill`, `.hud-chip` and `.globe-label` get it automatically; add the `.glass` class to anything new that floats over the globe. Don't put your own `::before` on those classes, and don't give `.globe-label` a position (MapLibre needs it absolute). Inside a card, `.chip`, `.dot-tag`, `.data-grid` tiles and `.alert-hint` use a lighter tint with a top highlight and no blur of their own. With `prefers-reduced-transparency` the glass falls back to solid `--panel-solid`; if you give a card a `background` of its own, repeat that rule for it.

Spacing: cards use `--card-pad` (22px, 18px on phones) and `--radius-card` (20px), with 16px between cards. Inner tiles use `--radius-tile` (12px) and chips `--radius-chip` (8px). Buttons and toggles are capsules (999px radius) at least 36px tall.

Conventions: sentence-case labels (no ALL-CAPS eyebrows), cards use the `.card` class, small tags use `.chip`, numbers use `--mono` with `tabular-nums`. A row of choices, such as a filter or a page's tabs, is `.segments` with `.segment` buttons (`aria-pressed`) or links (`aria-current`). A list of things is `.row-list` with `.row`. A button that deletes or suspends is amber (`.is-danger`). Use `:focus-visible` teal outlines.

**Motion.** The interface behaves like flight instruments: something moves because live data moved it, or because someone pressed something. Nothing loops for decoration. No libraries: CSS, MapLibre's own camera and small hooks.

- Tokens: `--spring` for things that arrive (a little past the end and back), `--ease-out` for fading and sliding, `--quick` (.2s) and `--settle` (.5s). Entrances: `rise-in`, `drop-in` and `fade-in` in `App.css`.
- All of it goes inside `@media (prefers-reduced-motion: no-preference)`. Without it everything still works, it just doesn't move.
- `<Rolling text="2,949" />` is a number whose digits turn like an altimeter. `<TargetLock key={id} lngLat={…} />` snaps onto the selected thing, and `<MapLabel key={id} …>` opens again for each new one.
- The edge of the glass lights up near the mouse (`useCursorLight.js` says where it is, the shared rim in `App.css` draws it). The chosen buttons in a row are droplets: Air, Water and Land each have one that joins its neighbour's, and `.segments` has one that slides.

Things to know before you animate something here:

- **Fade the glass element itself, never what's around it.** Opacity on `.side-panel`, `.layer-section`, `.hud` or a dialog switches off the blur inside until the fade is over.
- **Animate `translate` and `scale`, not `transform`.** Banners, pop-ups and the readout on phones are positioned with `transform`.
- **Slide or fade large things, don't scale them.** The browser paints a card that changes size twice, one that only moves once. And don't ask for sizes such as `clientWidth` on every `move` of the map: the browser then works out the layout again each time.
- **MapLibre sets `transform` and `opacity` on everything pinned to the globe.** Animate something inside it, or `clip-path`.
- **Every redraw of the map blurs all the glass over it again.** So no endless animation in map layers. It's also why icons appear at once (`fadeDuration: 0`): to fade them in, the map would draw 18 more frames after every change of a source.
- **`text-shadow` is cut off inside a digit drum.** Use `filter: drop-shadow()` on what's around it.

Layout: the globe fills the screen. The top bar (brand on the left, Home and the layer toggle centred; feed notices, the bell and your account on the right), HUD (bottom-left) and side panel (right, 384px) float over it. Below 1340px the middle sits next to the brand, to leave room on the right; below 1020px it gets a row of its own. Below 900px the globe is 62vh on top and the cards stack underneath. Whatever starts under the top bar uses `top: var(--topbar-height)`; a module's follow banner (a `.glass` element with `follow-banner` in its class name) gets that by itself.

## Adding your module (Water or Land)

**Start with `docs/water-and-land-guide.md`:** setup, tested starter code, data sources and a plan for each feature. What follows is the short version.

Your folder already exists and is registered, so the toggle button works. All your work goes in `src/features/<your module>/`; you shouldn't need to edit `App.jsx` or anything in `shared/`.

1. **Your component** is `features/water/WaterLayer.jsx` or `features/land/LandLayer.jsx`. It's mounted while your toggle is on, and what it returns shows in the side panel.
2. **Data:** put fetching and parsing in a plain JS file in your folder (like `air/aircraft.js`). Refetch on `useViewport()` changes if your data depends on the visible area; Land can use `navigator.geolocation.watchPosition` instead. For an external API or anything saved in the database, add a server route (see "Adding your server side" below). Never put API keys in client code.
3. **Draw on the globe** with the hooks, in this order. Prefix every id with your module name (`water-ships`, `land-traffic`):

   ```jsx
   useMapImage('water-ship', () => sdfIcon(SHIP_PATH))   // only for icons
   useGeoJsonSource('water-ships', shipsGeoJson)          // updates whenever shipsGeoJson changes
   useMapLayer({ id: 'water-ships', type: 'symbol', source: 'water-ships', layout: { 'icon-image': 'water-ship', 'icon-rotate': ['get', 'course'] }, paint: { 'icon-color': ['get', 'color'] } })
   useMapClick('water-ships', (feature) => select(feature.properties.mmsi))
   ```

   Pass `useMapLayer` a constant defined outside your component; it reads the spec once. For a location dot with an accuracy ring, use `type: 'circle'` layers. For a traffic tile overlay, call `map.addSource`/`map.addLayer` yourself inside a `useEffect` with the map from `useMap()`, and remove them in its cleanup.
4. **Selection:** `const { selectedId, select, isFree, autoSelect } = useSelection()`. Show your details and `<MapLabel>` only for your own `selectedId`. Use `select` for what the user presses, and `autoSelect` when your layer picks something by itself.
5. **HUD:** while you own the selection, wrap your readout in `<Hud>`. Reuse the `.hud-coord` / `.hud-chip` classes for the same look.
6. **Status:** call `useReportStatus({ state: 'live', updatedAt, message, summary })` so your toggle shows a dot, and your tile on the home page says something like "12 ships in view".
7. **Panels:** build them from the shared classes in `App.css`: `.card`, `.card-title`, `.card-note`, `.chip`, `.data-grid`, `.dot-tag`, `.details-title`, `.details-subtitle`, `.ghost-button`. Put your own styles in a CSS file in your folder (like `air/air.css`).
8. **Home page:** once you save things for a user, show them there too: write a component that returns `.card`s and add it to your `layer.js` as `Dashboard` (see "Home page").
9. **Flip `defaultOn` to `true`** in your `layer.js` when your module is ready to show on load.
10. Run `npm run lint`, `npm test` and `npm run build` before you push.

If your layer throws, only your section shows an error card ("The Water layer stopped working"); the rest of the app keeps running.

## Adding your server side

1. **Route:** in `server/src/features/<module>/routes.js` (already connected at `/api/<module>`), add e.g. `router.get('/zones', requireLogin, listZones)`.
2. **Controller:** write `listZones(req, res)` in a `controller.js` next to it. `req.user` is `{ id, name, email, role }`.
3. **Table:** add a model to `server/prisma/schema.prisma`, prefixed with your module (`WaterZone`). Link it to its owner with a `userId` field and a relation to `User`.
4. **Migrate:** stop the server, run `npx prisma migrate dev --name add_water_zone` in `server/`, start it again. Commit the new migration folder. Pull before creating a migration, and never edit one that is already merged.
5. **Client:** `await call('GET', '/api/water/zones')` from `shared/api`. `const { user } = useAuth()` from `shared/auth/authContext` says whether someone is logged in.
6. **Locks:** online the database is TiDB, not MariaDB. There, a normal read after `SELECT … FOR UPDATE` misses what others saved while you waited, unless the transaction has `{ isolationLevel: 'ReadCommitted' }` (see `sendReport` in `reportsController.js`).
7. **API keys:** put them in `server/.env` (and in Render's environment settings), add the name to `server/.env.example`, read them with `process.env`.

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
- **Layer toggle and plug-in modules:**
  - Added the Air / Water / Land toggle in the top bar. Choices are saved in `localStorage`, and each button shows a status dot.
  - Split the app into `shared/` (globe, map hooks, selection, status, HUD slot, error boundary) and `features/<module>/`.
  - Air moved into `features/air/` as the first module. Water and Land are registered starters with empty-state cards.
  - Map hooks add and remove sources, layers, icons and click handlers automatically when a layer is turned on or off.
  - Shared CSS classes were renamed to be module-neutral (`.dot-tag`, `.details-title`, `.details-subtitle`, `.card-note`, `.globe-label-key`). Air-only styles moved to `features/air/air.css`.

- **Switched the air feed from OpenSky to adsb.fi / adsb.lol:**
  - OpenSky's anonymous quota (about 400 credits a day per IP, 4 per hemisphere-sized request) ran out after ~100 map moves and locked the IP out for ~24 h (HTTP 429).
  - `toAircraft` now parses readsb JSON (feet, knots, ft/min converted to SI). These feeds have no origin country, so the details card shows aircraft type and registration (`description`) instead, plus which feed the data came from.
  - Fetching is throttled as described in "The Air layer, as the example". Checked in headless Chrome with live data and with the feeds blocked.

- **Liquid glass restyle:** every card, button and pill now uses the shared glass recipe (see "Design system"), with more padding and spacing throughout. The data grid became separate glass tiles. `.chip-level` became `.chip.chip-level`, because `air.css` loads before `App.css` and the level colour was being overridden by `.chip`. The layer toggle moved to the top centre (the top bar is a three-column grid).

- **Added the backend:** Express + Prisma + MySQL in `server/`, sign up / log in / log out, User and Admin roles, and the aircraft feeds moved behind `/api/air/aircraft`. MySQL replaced the planned PostgreSQL because the team already uses XAMPP.

- **Flight search and follow (Air, Module 2):** search box over the Air cards, a followed-flight card, a banner on the globe and a live trail. Added `/api/air/search` and `/api/air/aircraft/:hex`. See "Search and follow" above.

- **Aircraft watchlist (Air, Module 3):** save aircraft with a nickname, notes and tags; edit and delete; live airborne status and a ring on the map. Added the `AirWatchlist` table. See "Watchlist" above.

- **Position history and replay (Air, Module 3):** positions of watched aircraft are recorded each minute and can be replayed from the watchlist. Added the `AirPosition` table. See "Position history" above.

- **Air traffic charts (Air, Module 3):** users save areas, and a chart shows how many planes were flying there over time, by altitude. Added the `AirRegion` and `AirTrafficSample` tables. See "Air traffic charts" above.

- **Watchlist notifications (Air, Module 3):** a pop-up and a list when a watched aircraft becomes active. Added the `AirNotification` table. See "When a watched aircraft becomes active" above.

- **Saved snapshots (Air, Module 1):** the live map saves each feed answer in the `AirSnapshot` table and shows those real planes, with their age, when both feeds are down. See "Saved snapshots" above.

- **Accounts (shared):** a page to change your name, email and password, log out other devices and delete your account; suspended accounts, temporary passwords and a limit on wrong passwords on the server; pages that open over the globe. Deployments no longer reset the admin's password. See "Pages" and "Accounts" above.

- **Live channel and notifications for every module (shared):** Socket.IO tells open pages what changed; a bell and a pop-up show notifications from any module. The `Notification` table replaced `AirNotification`, and its rows were copied over. See "Live channel" and "Notifications" above.

- **Admin pages, problem reports and announcements (shared):** admins search accounts, change roles, suspend, delete, give temporary passwords, answer problem reports and send everyone a message. Added the `Report` and `Announcement` tables. See "Admin pages" and "Problem reports and announcements" above.

- **Home page (shared):** a page with a tile for every module, your saved aircraft, the traffic in one of your areas and your latest notifications. Modules add their own cards with `Dashboard` in `layer.js`. The status "demo data" became "Not live", because saved positions are real, only old. Below 1020px Home and the toggle get a row of their own. See "Home page" above.

- **Motion (shared):** the app opens in space and lands on Bangladesh, pages lift the camera to orbit, glass reacts to the mouse, and menus, pop-ups and cards arrive instead of appearing. Added digits that turn, the target lock, and stars and a compass ring behind the globe. This replaced the rule "motion only in response to the user, except the single fly-in on load". See "Motion" under "Design system", "How the shell works" and "Pages".

- **Motion (Air):** planes fly on between two reports, the followed one with a fading trail. The readout and the gauge turn like instruments, chart bars grow, brackets replaced the halo around the selected plane, and planes shrink to sparks seen from orbit. The readout shows three decimals. See "Between two reports" above.

- **Layer choices no longer remembered:** `App.jsx` stopped saving which layers are on in `localStorage`; every visit opens with the `defaultOn` layers. Layers can still be on together.

## Known gaps

- History, traffic counts and notifications only work while the server runs. The free Render server sleeps after 15 minutes without visitors, so online there are gaps.

- Partial search only covers the area on screen, and a registration typed without its hyphen is only found there too.

- The login limit and the live channel live in the server's memory: the limit resets when the server restarts, and both assume there is one server.
- There is no email service, so emails aren't verified and a forgotten password needs an admin. Sign up says when an email already has an account.
- Land's live roads and incidents come from TomTom and need a `TOMTOM_KEY` (`liveTraffic.js`). TomTom has no traffic for Bangladesh, and only a few of its roads: there Land shows "Not live" and planned routes are estimates. For a demo in Dhaka, set `DEMO_TRAFFIC="true"` and run `npm run land:seed-traffic` in `server/`, never on the online database.
- The daily limits on TomTom requests (`DAILY_LIMITS`, under the free monthly allowance) are kept in memory and start again when the server restarts. After that, and without a key, a route is an estimate and says so.
- A Land trip is only recorded, and a shared location only updated, while the page is open with Land on.
- The production bundle is ~1.4 MB, mostly MapLibre. Vite warns about chunk size; that's harmless.
- Planes on the WebGL map can't be selected by keyboard.
- The feeds answer at most a 250 nm circle, so a zoomed-out globe only shows traffic near its centre.
- adsb.fi allows about 1 request a second and is for non-commercial use. adsb.lol is slower (5–25 s for a 250 nm circle).

## Git rules for this repo

- Commit under your own GitHub account. Don't add AI co-author trailers (`Co-Authored-By: Claude…`) or any other AI attribution to commits or PRs.
- Branch names like `air/watchlist`, `water/live-map`, `land/location`. Keep `main` working.
