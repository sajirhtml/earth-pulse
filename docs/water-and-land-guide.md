# Water and Land: how to pick up your module

This guide is for **Member 2 (Water, live ships)** and **Member 3 (Land, your location and road traffic)**, and for the AI assistant you work with. It takes you from a fresh laptop to a finished module. Your first features are built, so [Water](#8-member-2-water) and [Land](#9-member-3-land) say where to continue.

The Air module is finished, so almost everything you need to do has already been done once in this project. When you're stuck, look at how Air did it.

Facts about outside services (ship data, traffic data, addresses) were checked on **10 December 2026**. They can change, so check the linked pages if something doesn't behave as described.

**Contents**

1. [Start here](#1-start-here)
2. [Rules](#2-rules)
3. [Set up your laptop](#3-set-up-your-laptop)
4. [Working with Git](#4-working-with-git)
5. [How your module plugs into the app](#5-how-your-module-plugs-into-the-app)
6. [Saving things: server and database](#6-saving-things-server-and-database)
7. [Things that will trip you up](#7-things-that-will-trip-you-up)
8. [Member 2: Water](#8-member-2-water)
9. [Member 3: Land](#9-member-3-land)
10. [Shared features](#10-shared-features)
11. [Before you push](#11-before-you-push)

---

## 1. Start here

### What already works

| Part | State |
|---|---|
| The 3D globe, top bar, Air / Water / Land buttons, side panel | Done |
| Sign up, log in, log out, User and Admin roles, account page, admin pages | Done |
| Express server, MySQL database, deployment steps | Done |
| Notifications and live updates for every module, home page | Done |
| Air module: live map, search and follow, watchlist, history replay, charts, notifications | Done |
| **Water module** | Module 1 done: live ships on the map. Modules 2 and 3 are yours to build. |
| **Land module** | Module 1 done: your location, its address and follow mode. Modules 2 and 3 are yours to build. |

Your button, your folder and your server address already exist:

| | Water | Land |
|---|---|---|
| Browser code | `src/features/water/` | `src/features/land/` |
| Server code | `server/src/features/water/` | `server/src/features/land/` |
| Server addresses start with | `/api/water` | `/api/land` |
| Database tables start with | `Water` | `Land` |
| Branch names like | `water/live-map` | `land/location` |

### Before your next feature

1. Pull `main` and [bring your laptop up to date](#3-set-up-your-laptop): `npm install` in both folders, then `npx prisma migrate dev` in `server/`.
2. Check that your module still works, on its own and with the other two on.
3. Start a [new branch](#4-working-with-git) for the feature.

The numbered steps at the start of sections 8 and 9 are the starter code your module grew from. They're still there to look things up.

### If you're using an AI assistant

Open the project folder in your editor and give it this, with your own module filled in:

> Read CLAUDE.md and docs/water-and-land-guide.md. I'm Member 2 and I own the Water module.
>
> Follow the rules in section 2 of the guide. Only change my own folders, plus my models in server/prisma/schema.prisma and my own test files. Ask me before changing anything in src/shared/, server/src/shared/ or the Air module.
>
> Module 1 is built. Let's do one feature at a time, starting with Module 2. Tell me how to check it works, and explain the code so I can explain it myself.

(Member 3: say "I'm Member 3 and I own the Land module".)

One feature per conversation works much better than asking for the whole module at once. You'll be asked about your code in the presentation, so ask the assistant to explain anything you don't follow.

---

## 2. Rules

These apply to you and to your AI assistant.

1. **Read [CLAUDE.md](../CLAUDE.md) first.** It describes the project and the design.
2. **Stay in your own folders.** Don't edit anything in `features/air/`.
3. **`shared/` belongs to everyone.** Change it only in a small pull request that all three review.
4. **Prefix everything with your module:** map ids (`water-ships`), server addresses (`/api/land/places`), tables (`WaterZone`).
5. **Copy, don't import, from Air.** If you need something from `features/air/`, copy it into your folder. If two modules really should share it, move it to `shared/` in a pull request.
6. **Commit under your own GitHub account.** Each member is graded on their own commits. Don't add AI co-author lines (`Co-Authored-By: …`) or any other AI credit to commits or pull requests.
7. **API keys stay on the server**, in `server/.env`. Never put a key in anything under `src/`, and never commit `.env`.
8. **Never run `prisma migrate dev` against the online database.** It can erase it.
9. **Keep `main` working.** Do your work on a branch and merge it when it runs.

---

## 3. Set up your laptop

Install these first:

- [Node.js](https://nodejs.org) **24 or newer**
- [Git](https://git-scm.com)
- [XAMPP](https://www.apachefriends.org) (for the MySQL database)
- A code editor such as VS Code

Then:

```sh
git clone https://github.com/sajirhtml/earth-pulse.git
cd earth-pulse
npm install
cd server
npm install
cp .env.example .env
```

Open `server/.env` and fill it in. `DATABASE_URL` already works with XAMPP. Put any long random text in `JWT_SECRET`, and choose an `ADMIN_PASSWORD`.

Start **MySQL** in the XAMPP Control Panel, then, still in `server/`:

```sh
npx prisma migrate dev    # creates the database and its tables
npx prisma db seed        # creates the admin account
```

Now run the app. You need **two terminals**, both left open:

```sh
# terminal 1, in server/
npm run dev        # the API, on http://localhost:3000

# terminal 2, in the project root
npm run dev        # the app, on http://localhost:5173
```

Open <http://localhost:5173>. It's working if:

- you see a globe with aircraft on it,
- pressing **Water** or **Land** adds a card to the side panel,
- you can sign up and log in.

| Problem | Fix |
|---|---|
| "Can't reach database server" | MySQL isn't started in XAMPP |
| The top bar says "Live air feed unavailable" | The server in terminal 1 isn't running |
| "Port 3000 is already in use" | Another copy of the server is still running. Close it. |
| Something broke right after `git pull` | Run `npm install` in both places, then `npx prisma migrate dev` in `server/` |

---

## 4. Working with Git

Once, so your commits count as yours (use the email on your GitHub account):

```sh
git config user.name "Your Name"
git config user.email "you@example.com"
```

For each feature:

```sh
git switch main
git pull
git switch -c water/live-map          # a new branch for this feature

# ...work, then check it (section 11)...

git add src/features/water server/src/features/water
git commit -m "Add live ships to the Water module"
git push -u origin water/live-map
```

Then open a pull request on GitHub and merge it. Commit often: several small commits show your work better than one big one.

Add files by name or folder, as above. If you changed the database, also add `server/prisma/`. If you wrote a server test, add that file too (for example `server/test/water.test.js`). Run `git status` to see anything you've missed.

**Merge conflicts are most likely in `server/prisma/schema.prisma`**, because everyone adds lines to the `User` model. The fix is almost always to keep both people's lines.

---

## 5. How your module plugs into the app

Each module is one React component (`WaterLayer.jsx` or `LandLayer.jsx`), registered by the `layer.js` file next to it.

- While your button is **on**, your component is mounted. **What it returns appears in the side panel.**
- It draws on the globe using hooks. Everything added with them is removed when the button is turned off.
- When your module is ready to show when the app first opens, set `defaultOn: true` in your `layer.js`.

### The tools you have

All paths are inside `src/shared/`.

| You want to | Use | From |
|---|---|---|
| Get the map | `useMap()` | `map/mapContext` |
| Know what area is on screen | `useViewport()` gives `{ bounds, center }`, or `null` at first | `map/mapContext` |
| Move the camera | `flyTo(map, [lng, lat], zoom)` | `map/mapContext` |
| Put data on the map | `useGeoJsonSource(id, geojson)` | `map/mapHooks` |
| Draw that data | `useMapLayer(spec)` ([layer types](https://maplibre.org/maplibre-style-spec/layers/)) | `map/mapHooks` |
| React to a click | `useMapClick(layerId, (feature) => …)` | `map/mapHooks` |
| Add your own icon | `useMapImage(id, () => sdfIcon(svgPath))` | `map/mapHooks` |
| Show a name tag on the map | `<MapLabel key={id} lngLat={[lng, lat]}>`. The `key` makes it open again for the next thing you select | `map/MapLabel` |
| Mark the selected thing on the map | `<TargetLock key={id} lngLat={[lng, lat]} />`: four brackets that snap onto it | `map/TargetLock` |
| Show a number that turns to its new value | `<Rolling text="12.4" />`, for example in your `<Hud>` | `ui/Rolling` |
| Select something | `useSelection()` gives `{ selectedId, select, isFree, autoSelect }` | `layers/layerContext` |
| Colour the dot on your button, and say how you're doing on the home page | `useReportStatus({ state, updatedAt, message, summary })` | `layers/layerContext` |
| Fill the bottom-left readout | `<Hud>…</Hud>`, only while something of yours is selected | `layers/Hud` |
| Know who is logged in | `useAuth()` gives `{ user }`, `null` when logged out | `auth/authContext` |
| Show a short message at the bottom | `const notice = useNotice()`, then `notice('Saved')` | `ui/noticeContext` |
| Do something when your notification is pressed | `useOpenRequest((target) => …)` ([6.6](#66-telling-a-user-something)) | `layers/layerContext` |
| Load a list and keep it up to date | `const { data, error, reload } = useLiveData(load, event)`. `load` is a function outside your component, or wrapped in `useCallback` | `live/useLiveData` |
| Ask "are you sure?" first | `<ConfirmDialog title confirm action onClose>…</ConfirmDialog>` | `ui/ConfirmDialog` |
| Show a date or time | `whenLabel(time, now)`, `dateLabel(time)` | `time.js` |

Use `select` for what the user presses, and `autoSelect` when your layer picks something by itself. `autoSelect` does nothing if the selection has changed in the meantime, so an answer that arrives late can't undo what the user just chose.

`state` is one of `'live'`, `'demo'` (shown as "Not live"), `'loading'`, `'error'` or `'idle'`. A `message` shows as a notice in the top bar.

**Coordinates are always `[longitude, latitude]`** on the map, in that order. Getting them backwards is the most common map bug.

### Your part of the home page

The home page has a tile for each module. Yours says "On" until your module sends a `summary`: a few words that make sense by themselves. These lines have been tried, and they work as written.

Water, in `WaterLayer.jsx`:

```jsx
useReportStatus({
  state: feed.state,
  updatedAt: feed.updatedAt,
  message: feed.message,
  summary: feed.updatedAt ? `${feed.features.length} ships in view` : '',
})
```

Land, in `LandLayer.jsx`, is one more line inside the `useReportStatus({ … })` that is already there:

```jsx
summary: addressInfo.locality,
```

Once you save things for a user (a watchlist, zones, places), show them there as well. Write a component and name it in your `layer.js`:

```jsx
// features/land/LandDashboard.jsx
import useLiveData from '../../shared/live/useLiveData'
import { loadPlaces } from './placesApi' // your own: () => call('GET', '/api/land/places')

export default function LandDashboard({ onOpen }) {
  // Loads them again when your server calls sendToUser(userId, 'places'), and every 30 seconds
  const { data: places, error } = useLiveData(loadPlaces, 'places')
  return (
    <article className="card">
      <h3 className="card-title">Your places</h3>
      {error && <p className="card-note">{error}</p>}
      {places?.map((place) => (
        <button key={place.id} type="button" className="ghost-button" onClick={() => onOpen(String(place.id))}>
          {place.name}
        </button>
      ))}
    </article>
  )
}

// features/land/layer.js: import it, and add one line to the object
Dashboard: LandDashboard,
```

- `onOpen(target)` opens the map with your module on, and your layer gets the target through `useOpenRequest`, just like when a notification is pressed ([6.6](#66-telling-a-user-something)).
- It shows to people who are logged in, also while your module is off. So it loads its own data and can't use `useMap`, `useViewport`, `useSelection` or `useReportStatus`.
- `src/features/air/AirDashboard.jsx` is a finished one.

### Making it look like the rest of the app

Use the shared classes: `card`, `card-title`, `card-note`, `chip`, `chip-row`, `data-grid`, `dot-tag`, `details-title`, `details-subtitle`, `ghost-button`. Add `glass` to anything that floats over the globe.

Use the colour variables (`var(--accent)`, `var(--warning)`, `var(--muted)`, …) from the top of `src/App.css`. Red (`--critical`) is only for emergencies. Put your own styles in a CSS file in your folder, such as `water.css`, and import it in your component.

Your cards and readout already come in and go out by themselves. If you add an animation of your own, read "Motion" in [CLAUDE.md](../CLAUDE.md) first: something moves because live data moved it or because someone pressed something, nothing loops, and it all goes inside `@media (prefers-reduced-motion: no-preference)`.

```jsx
<article className="card">
  <h2 className="card-title">Selected ship</h2>
  <dl className="data-grid">
    <div><dt>Speed</dt><dd>12.4 kn</dd></div>
    <div><dt>Course</dt><dd>090°</dd></div>
  </dl>
</article>
```

---

## 6. Saving things: server and database

Anything that must be saved (zones, places, trips) or that needs an API key goes through the server. It takes four pieces. Here is a complete example, saving zones for Water. Land does the same with its own names.

Water's saved-zone feature lets signed-in users draw, name, rename, redraw and delete up to five polygons. The vessel watchlist holds up to 100 MMSIs per user, with a name and private notes. Both use authenticated `/api/water` routes and are managed in the Water layer.

The server samples each saved zone about every five minutes. It counts vessels by AIS type and stores the samples for seven days; the Water card charts the last 24 hours or seven days. A zone's first successful sample establishes its baseline. Later AIS positions observed crossing its boundary are logged for 30 days. If the owner watches that vessel, the owner receives a Water notification that opens and follows it. The zone's buffered bounding box must fit the provider's 100-square-degree request limit. No samples or crossings are recorded while the server is stopped or the AIS feed cannot answer.

These schema additions are in `server/prisma/migrations/20261228182646_add_water_watchlist_zone_tracking/`; stop the server and run `npx prisma migrate dev` from `server/` before starting it again.

When a signed-in user follows a ship, Water also records that ship's distinct AIS position reports in `WaterPosition` for up to seven days. Ordinary map-area loads and anonymous detail requests do not write rows, and repeated reports for the same position are skipped.

### 6.1 The table

Add your model to the bottom of `server/prisma/schema.prisma`:

```prisma
model WaterZone {
  id        Int      @id @default(autoincrement())
  userId    Int
  user      User     @relation(fields: [userId], references: [id], onDelete: Cascade)
  name      String   @db.VarChar(40)
  corners   String   @db.Text // JSON text: [[lng, lat], ...]
  createdAt DateTime @default(now())

  @@index([userId])
}
```

and one line inside the existing `model User { … }`:

```prisma
  waterZones   WaterZone[]
```

Then **stop the server** (Ctrl+C in terminal 1) and run, in `server/`:

```sh
npx prisma migrate dev --name add_water_zone
npm run dev
```

This creates a folder in `server/prisma/migrations/`. **Commit it.** Never edit a migration that's already on `main`, and `git pull` before creating a new one.

The admin page shows how many things each person has saved. To count your table too, add `waterZones: 'Zones'` to `SAVED` in `server/src/shared/adminController.js`. Admins only ever see the number.

### 6.2 The functions

Create `server/src/features/water/zonesController.js`:

```js
// Saved zones. Every query includes userId, so people only ever reach their own.
import { prisma } from '../../db.js'

const toZone = ({ id, name, corners }) => ({ id, name, corners: JSON.parse(corners) })
const isCorner = (c) => Array.isArray(c) && c.length === 2 && c.every(Number.isFinite)

export async function listZones(req, res) {
  const zones = await prisma.waterZone.findMany({ where: { userId: req.user.id } })
  res.json({ zones: zones.map(toZone) })
}

export async function addZone(req, res) {
  const name = typeof req.body?.name === 'string' ? req.body.name.trim() : ''
  const corners = req.body?.corners
  if (!name || name.length > 40) {
    return res.status(400).json({ error: 'Give the zone a name of up to 40 characters' })
  }
  if (!Array.isArray(corners) || corners.length < 3 || corners.length > 100 || !corners.every(isCorner)) {
    return res.status(400).json({ error: 'A zone needs 3 to 100 corners' })
  }
  // The owner comes from the login cookie, never from the request body.
  const zone = await prisma.waterZone.create({
    data: { userId: req.user.id, name, corners: JSON.stringify(corners) },
  })
  res.status(201).json({ zone: toZone(zone) })
}

export async function deleteZone(req, res) {
  if (!/^\d{1,9}$/.test(req.params.id)) return res.status(404).json({ error: 'No such zone' })
  const { count } = await prisma.waterZone.deleteMany({
    where: { id: Number(req.params.id), userId: req.user.id },
  })
  if (!count) return res.status(404).json({ error: 'No such zone' })
  res.sendStatus(204)
}
```

### 6.3 The addresses

In `server/src/features/water/routes.js`:

```js
// Water module (Member 2). These URLs start with /api/water.
import { Router } from 'express'
import { requireLogin } from '../../shared/requireLogin.js'
import { listShips } from './controller.js'
import { addZone, deleteZone, listZones, updateZone } from './zonesController.js'

const router = Router()

router.get('/ships', listShips)

router.get('/zones', requireLogin, listZones)
router.post('/zones', requireLogin, addZone)
router.put('/zones/:id', requireLogin, updateZone)
router.delete('/zones/:id', requireLogin, deleteZone)

export default router
```

(The `/ships` lines come from [Water step 2](#step-2-switch-to-real-ships). Leave them out if you haven't done it yet.)

`updateZone` handles the authenticated `PUT /zones/:id` route for renaming or redrawing; see `server/src/features/water/zonesController.js`.

`requireLogin` refuses visitors who aren't logged in, and gives your function `req.user`: `{ id, name, email, role }`.

### 6.4 Calling it from the browser

`call` in `src/shared/api.js` sends a request to our server and throws a readable error:

```js
import { call } from '../../shared/api'

const { zones } = await call('GET', '/api/water/zones')
await call('POST', '/api/water/zones', { name: 'Helsinki port', corners })
await call('DELETE', `/api/water/zones/${id}`)
```

Check `useAuth().user` first, and show "Log in to save zones" when it's `null`.

### 6.5 A test

Create `server/test/water.test.js`:

```js
import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { startServer, request } from './helpers.js'

let server
before(async () => { server = await startServer() })
after(() => server.close())

// Test accounts must end in @test.local: the helpers delete them afterwards.
async function newUser(email) {
  const res = await request(server.url, 'POST', '/api/auth/signup', { name: 'Test', email, password: 'password123' })
  return res.cookie
}

const zone = { name: 'Port', corners: [[24, 60], [25, 60], [25, 61]] }

test('zones need a login', async () => {
  assert.equal((await request(server.url, 'GET', '/api/water/zones')).status, 401)
})

test('you can save and delete a zone, and nobody else can see or delete it', async () => {
  const mine = await newUser('water-a@test.local')
  const theirs = await newUser('water-b@test.local')

  const saved = await request(server.url, 'POST', '/api/water/zones', zone, mine)
  assert.equal(saved.status, 201)
  const path = `/api/water/zones/${saved.body.zone.id}`

  assert.deepEqual((await request(server.url, 'GET', '/api/water/zones', null, mine)).body.zones, [saved.body.zone])
  assert.deepEqual((await request(server.url, 'GET', '/api/water/zones', null, theirs)).body.zones, [])
  assert.equal((await request(server.url, 'DELETE', path, null, theirs)).status, 404)
  assert.equal((await request(server.url, 'DELETE', path, null, mine)).status, 204)
})

test('a zone with two corners is refused', async () => {
  const cookie = await newUser('water-c@test.local')
  const res = await request(server.url, 'POST', '/api/water/zones', { name: 'Line', corners: [[24, 60], [25, 60]] }, cookie)
  assert.equal(res.status, 400)
})
```

Run all server tests with `npm test` in `server/`, or one file with `npm test -- test/water.test.js`. MySQL must be running. They use a database of their own, `earth_pulse_test`, so your accounts are safe.

For a finished, bigger version of this pattern, read `server/src/features/air/watchlistController.js`, then on the browser side `watchlistApi.js`, `useWatchlist.js` and `components/WatchlistCard.jsx` in `src/features/air/`.

### 6.6 Telling a user something

The bell in the top bar and the pop-up over the globe work for every module. You don't need a table or a page of your own. On the server:

```js
import { notify } from '../../shared/notifications.js'

await notify([zone.userId], {
  module: 'water',
  title: `${ship.name} entered ${zone.name}`,
  body: 'Cargo ship, 12 knots',
  target: ship.mmsi, // what pressing it should show
})
```

The first argument is a list of user ids. `notify` never throws, so it can't break the job that calls it. The user sees it at once if they have the app open.

Pressing it turns your module on and hands it the `target`, always as text. In your layer, say what to do with it:

```jsx
import { useOpenRequest } from '../../shared/layers/layerContext'

useOpenRequest((mmsi) => select(mmsi))
```

Your layer may have been off until that moment, so it may not have loaded anything yet. If you have to ask the server first, make the function `async`, as `AirLayer.jsx` does.

When the user deletes the thing it was about, take its notifications back with `removeNotifications(userId, 'water', mmsi)`.

---

## 7. Things that will trip you up

- **`useMapLayer` reads its settings once.** Define the settings as a constant outside your component. To change what's drawn, change the data (or call `map.setFilter`).
- **Order matters:** `useMapImage`, then `useGeoJsonSource`, then `useMapLayer`, then `useMapClick`. Layers added later are drawn on top.
- **Your component disappears when its button is turned off.** Anything you start in a `useEffect` (timers, location watching, `map.on(...)`) must be stopped in its cleanup.
- **Air selects an aircraft by itself** whenever nothing is selected. Turn Air off while testing yours if that gets in the way.
- **`App.css` loads after your CSS**, so it wins ties. To override a shared class, use two classes: `.water-card.card { … }`.
- **The lint check rejects `Date.now()` or `new Date()` while rendering.** Get the time inside an effect or an event handler and keep it in state.
- **The map only zooms in to level 14.** Changing that is a change to `shared/`.
- **`opacity` on something around a card switches off the card's blur.** Fade the card itself.
- **MapLibre moves labels with `transform` and hides them with `opacity`.** Your CSS can't use those two on the label itself; animate something inside it.
- **Don't call outside services from the browser for each visitor.** Call them from the server and keep the answer for a while, as `server/src/features/air/feeds.js` does.
- **The server accepts at most 100 KB per request** (this matters for long recorded trips).
- **Restart the server after editing `.env`.** It restarts by itself for code changes, but not for that.
- **A server job that runs on a timer** (like Air's recorder) has to be started from `server/src/index.js`, which is shared. It's a two-line change; tell the others.

---

## 8. Member 2: Water

### Your four features

Copied from the requirements document:

| Module | Feature |
|---|---|
| 1 | "Users can view live ship positions on an interactive map. Vessels appear as icons colored by type (cargo, tanker, passenger, fishing, etc.), and selecting a vessel shows its name, MMSI, speed, course and reported destination." |
| 2 | "Users can search for a vessel by name or MMSI and follow it. A trail of its recent path and voyage details (destination, estimated arrival and draught as broadcast, last update time) are shown for the following vessel." |
| 3 | "Users can create, edit and delete named zones, such as ports or straits, by drawing them on the map, and can maintain a vessel watchlist with notes." |
| 3 | "The system logs when vessels enter or leave a saved zone and notifies users about watched vessels. Users can view charts of vessel counts by type in a zone over time." |

MMSI is a ship's nine-digit radio ID. AIS is the radio system ships use to broadcast their position.

### Where you are

**Module 1 is built. Continue with [Module 2](#module-2-search-and-follow).** Your ships come from [Open Waters](https://openwaters.io/ais/) instead of Digitraffic, which the rest of this section was written for. What that changes:

- It covers much more than Finnish waters, and it includes fishing vessels, so the two limits below are gone. On 23 December 2026 it had about 5,600 ships around Rotterdam and 1,700 around Singapore.
- **It had only one ship near Bangladesh, where the globe opens.** A button that flies to a busy port, such as Singapore, still helps. If your instructor expects ships near Bangladesh, check with them early.
- Your browser only has the ships in the visible area, not every ship, so searching that list by name finds only those. To look up one ship anywhere by its MMSI, there is your own `GET /api/water/vessels/:mmsi`.
- Your ships are GeoJSON features (`feature.properties.mmsi`, `sog`, `cog`), so the field names in the examples below differ from yours.

### Read this first: where ship data comes from

> **Don't use AISStream.io.** Many tutorials recommend it, but [its documentation](https://aisstream.io/documentation) says it shuts down on **31 December 2026**, and new accounts and API keys are already disabled.

Use **[Digitraffic](https://www.digitraffic.fi/en/marine-traffic/)**, free open data from Finland. No account, no key. Two limits you should know before you start:

1. **It only covers Finnish waters and the nearby Baltic Sea.** The globe opens on Dhaka, so your card needs a button that flies to the ships. (The starter has one.) If your instructor expects ships near Bangladesh, check with them early.
2. **It leaves out fishing vessels entirely**, and your first feature lists fishing as a type. Your choice: keep "Fishing" in the legend and explain that this source doesn't publish those ships, or ask your instructor whether that's acceptable.

### Step 1: put two demo ships on the map

Replace everything in `src/features/water/WaterLayer.jsx` with:

```jsx
import { useMemo } from 'react'
import { flyTo, useMap } from '../../shared/map/mapContext'
import { sdfIcon, useGeoJsonSource, useMapClick, useMapImage, useMapLayer } from '../../shared/map/mapHooks'
import MapLabel from '../../shared/map/MapLabel'
import { useReportStatus, useSelection } from '../../shared/layers/layerContext'

// Two made-up ships near Helsinki, to prove the drawing works before connecting real data.
const DEMO_SHIPS = [
  { mmsi: '1', name: 'Demo cargo', longitude: 24.95, latitude: 60.1, course: 90, color: '#6fc2c9' },
  { mmsi: '2', name: 'Demo tanker', longitude: 24.75, latitude: 60.05, course: 250, color: '#d9a35f' },
]

// A pointed hull in a 24×24 box, pointing north.
const SHIP_PATH = 'M12 2 17 9v12H7V9l5-7Z'
const createShipIcon = () => sdfIcon(SHIP_PATH)

// Layer settings live outside the component, because useMapLayer reads them only once.
const SHIPS_LAYER = {
  id: 'water-ships',
  type: 'symbol',
  source: 'water-ships',
  layout: {
    'icon-image': 'water-ship',
    'icon-rotate': ['get', 'course'],
    'icon-rotation-alignment': 'map',
    'icon-allow-overlap': true,
  },
  paint: { 'icon-color': ['get', 'color'] },
}

export default function WaterLayer() {
  const map = useMap()
  const { selectedId, select } = useSelection()
  const selected = DEMO_SHIPS.find((ship) => ship.mmsi === selectedId)
  useReportStatus({ state: 'demo' })

  const ships = useMemo(
    () => ({
      type: 'FeatureCollection',
      features: DEMO_SHIPS.map((ship) => ({
        type: 'Feature',
        geometry: { type: 'Point', coordinates: [ship.longitude, ship.latitude] },
        properties: { mmsi: ship.mmsi, course: ship.course, color: ship.color },
      })),
    }),
    [],
  )

  // Always in this order: icon, data, layer, click.
  useMapImage('water-ship', createShipIcon)
  useGeoJsonSource('water-ships', ships)
  useMapLayer(SHIPS_LAYER)
  useMapClick('water-ships', (feature) => select(feature.properties.mmsi))

  return (
    <>
      {selected && (
        <MapLabel lngLat={[selected.longitude, selected.latitude]}>
          <span className="globe-label-key">{selected.name}</span>
        </MapLabel>
      )}
      <article className="card">
        <h2 className="card-title">Ships</h2>
        <p className="card-note">{selected ? `Selected: ${selected.name}` : 'Click a ship on the map.'}</p>
        <button type="button" className="ghost-button" onClick={() => flyTo(map, [24.85, 60.08], 9)}>
          Go to Helsinki
        </button>
      </article>
    </>
  )
}
```

**Check:** press Water, then "Go to Helsinki". Two ship icons appear, and clicking one shows its name.

### Step 2: switch to real ships

Create `server/src/features/water/controller.js`:

```js
// Live ships from Digitraffic (Finnish open data, no key). The browser asks our server,
// and our server asks Digitraffic at most once a minute however many people are looking.
const SOURCE = 'https://meri.digitraffic.fi/api/ais/v1'
const CACHE_MS = 60 * 1000

async function ask(path) {
  const response = await fetch(SOURCE + path, {
    // They ask apps to name themselves. Don't put anything personal here.
    headers: { 'Digitraffic-User': 'student-project/ships 1.0', 'Accept-Encoding': 'gzip' },
    signal: AbortSignal.timeout(15000),
  })
  if (!response.ok) throw new Error(`Digitraffic returned ${response.status}`)
  return response.json()
}

// Positions and ship details come separately; this joins them by MMSI.
async function loadShips() {
  const tenMinutesAgo = Date.now() - 10 * 60 * 1000
  const [locations, vessels] = await Promise.all([ask(`/locations?from=${tenMinutesAgo}`), ask('/vessels')])
  const details = new Map(vessels.map((vessel) => [vessel.mmsi, vessel]))

  return locations.features.map(({ mmsi, geometry, properties }) => {
    const vessel = details.get(mmsi) ?? {}
    const [longitude, latitude] = geometry.coordinates
    return {
      mmsi: String(mmsi),
      name: vessel.name ?? '',
      type: vessel.shipType ?? 0,
      destination: vessel.destination ?? '',
      draught: vessel.draught ? vessel.draught / 10 : null, // sent in tenths of a metre
      eta: vessel.eta ?? null, // a packed number, not a time: see formatEta
      latitude,
      longitude,
      speed: properties.sog, // knots; 102.3 means unknown
      course: properties.cog, // degrees; 360 means unknown
      heading: properties.heading, // degrees; 511 means unknown
      updatedAt: properties.timestampExternal, // milliseconds
    }
  })
}

let cache = null // { expires, promise }

export async function listShips(req, res) {
  if (!cache || Date.now() >= cache.expires) {
    const promise = loadShips()
    cache = { expires: Date.now() + CACHE_MS, promise }
    promise.catch(() => (cache = null)) // don't remember failures
  }
  try {
    res.json({ ships: await cache.promise })
  } catch (error) {
    console.warn(`Ship data failed: ${error.message}`)
    res.status(502).json({ error: 'The ship data is not answering' })
  }
}
```

Replace `server/src/features/water/routes.js` with:

```js
// Water module (Member 2). These URLs start with /api/water.
import { Router } from 'express'
import { listShips } from './controller.js'

const router = Router()

router.get('/ships', listShips)

export default router
```

**Check:** open <http://localhost:3000/api/water/vessels?bbox=20,50,30,60> to see the current vessel data in that area.

### Module 1: finish the live map

1. Write a hook, `useShips.js`, that fetches `/api/water/ships` when your layer opens and every 60 seconds after. Cancel the timer and request in its cleanup.
2. Use those ships instead of `DEMO_SHIPS`. Report `'loading'`, `'live'` or `'error'` with `useReportStatus`.
3. Give each type a colour. The `type` number follows the AIS standard:

   ```js
   export function shipKind(type) {
     if (type === 30) return { label: 'Fishing', color: '#9fd08a' }
     if (type >= 60 && type <= 69) return { label: 'Passenger', color: '#cfe3e4' }
     if (type >= 70 && type <= 79) return { label: 'Cargo', color: '#6fc2c9' }
     if (type >= 80 && type <= 89) return { label: 'Tanker', color: '#d9a35f' }
     return { label: 'Other', color: '#7c8c8e' }
   }
   ```

4. When a ship is selected, show a card with **name, MMSI, speed, course and destination**. Handle missing values: speed `102.3`, course `360` and heading `511` mean "unknown", and many names and destinations are empty.
5. Point each icon along `heading`, or along `course` if heading is `511`.
6. Add a legend for the colours, and set `defaultOn: true`.

**Done when:** real ships appear in different colours, clicking one shows all five details, and turning Water off removes everything.

### Module 2: search and follow

1. **Search:** your browser already has every ship, so just filter the list. Match part of the name (ignore capitals) or the start of the MMSI. Show a few results; clicking one selects the ship and calls `flyTo`.
2. **Follow:** a "Follow" button on the selected ship. While following, refresh its position every 30–60 seconds, keep it centred with `map.easeTo`, and stop when the user drags the map (`map.on('dragstart', …)`) or presses Stop.
3. **Trail:** add each new position to a list and draw it as a `line` layer. The data only updates about once a minute, so the trail grows slowly. If you want a trail that's already there when someone presses Follow, have the server remember the last hour of positions each time it refreshes.
4. **Voyage details:** destination, estimated arrival, draught and last update time (`updatedAt`).

The estimated arrival (`eta`) needs decoding. Put this in `eta.js`:

```js
// "eta" is not a time. It packs month, day, hour and minute into one number.
// Returns "14 Dec 10:00", or null if the ship didn't say.
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

export function formatEta(eta) {
  const month = (eta >> 16) & 15
  const day = (eta >> 11) & 31
  const hour = (eta >> 6) & 31
  const minute = eta & 63
  if (month < 1 || month > 12 || day < 1) return null
  const date = `${day} ${MONTHS[month - 1]}`
  if (hour > 23 || minute > 59) return date // 24 and 60 mean "not given"
  return `${date} ${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`
}
```

Crews type destination and arrival in by hand, so expect old dates and odd spellings. The requirement says "as broadcast", so showing them unchanged is correct.

Look at how Air did it: `src/features/air/search.js`, `useFollow.js`, `trail.js`, `components/FlightSearch.jsx` and `components/FollowCard.jsx`.

**Done when:** you can type part of a ship's name, pick it, watch the map follow it with a trail, and see all four voyage details.

### Module 3, first feature: zones and a watchlist

Tables (start with `WaterZone` and the server code in [section 6](#6-saving-things-server-and-database), then add the watchlist):

```prisma
model WaterWatch {
  id        Int      @id @default(autoincrement())
  userId    Int
  user      User     @relation(fields: [userId], references: [id], onDelete: Cascade)
  mmsi      String   @db.VarChar(9)
  name      String   @default("") @db.VarChar(40)
  notes     String   @default("") @db.VarChar(1000)
  createdAt DateTime @default(now())

  @@unique([userId, mmsi])
}
```

Also add `waterWatches WaterWatch[]` inside `model User`.

| Address | Does |
|---|---|
| `GET`, `POST /api/water/zones` | list, create |
| `PUT`, `DELETE /api/water/zones/:id` | edit, delete |
| `GET`, `POST /api/water/watchlist` | list, add a ship |
| `PUT`, `DELETE /api/water/watchlist/:id` | edit notes, remove |

The Water zone API supports list, create, edit (`PUT`) and delete. The browser lets you rename or redraw an existing zone.

**Drawing a zone:**

1. A "Draw zone" button switches on drawing mode, and calls `map.doubleClickZoom.disable()`.
2. Each `map.on('click', …)` adds a corner (`event.lngLat`). Draw the corners and the shape so far.
3. "Finish" (needs 3 or more corners) asks for a name and saves. "Cancel" throws it away.
4. Leaving drawing mode removes the click handler and turns double-click zoom back on.
5. Draw saved zones with a `fill` layer and a `line` layer.

Editing can be simple: rename, or redraw the shape.

**Done when:** you can draw, name, rename, redraw and delete a zone, add a ship to your watchlist with notes, edit and remove it, and it's all still there after reloading.

### Module 3, second feature: events, notifications and charts

This one runs on the server, because it has to keep watching when nobody has the page open.

**Is a ship inside a zone?**

```js
// Is the point [lng, lat] inside the zone? `corners` is [[lng, lat], ...] in drawing order.
export function isInside([x, y], corners) {
  let inside = false
  for (let i = 0, j = corners.length - 1; i < corners.length; j = i++) {
    const [xi, yi] = corners[i]
    const [xj, yj] = corners[j]
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside
  }
  return inside
}
```

**Tables:**

```prisma
model WaterZoneEvent {
  id      Int       @id @default(autoincrement())
  zoneId  Int
  zone    WaterZone @relation(fields: [zoneId], references: [id], onDelete: Cascade)
  mmsi    String    @db.VarChar(9)
  name    String    @default("") @db.VarChar(40)
  entered Boolean // false means it left
  at      DateTime

  @@index([zoneId, at])
}

model WaterZoneSample {
  id        Int       @id @default(autoincrement())
  zoneId    Int
  zone      WaterZone @relation(fields: [zoneId], references: [id], onDelete: Cascade)
  at        DateTime
  cargo     Int
  tanker    Int
  passenger Int
  fishing   Int
  other     Int

  @@index([zoneId, at])
}
```

Add these inside `model WaterZone`:

```prisma
  events  WaterZoneEvent[]
  samples WaterZoneSample[]
```

**The job**, once a minute:

1. Get the ships (export a function from your `controller.js` that uses the same cache).
2. For each zone, work out which ships are inside.
3. Compare with last time. New inside: log "entered". Seen outside now: log "left". A ship that's missing from the data hasn't necessarily left, so keep it as inside.
4. The first run after the server starts only remembers who is inside. Otherwise every restart logs every ship as "entered".
5. Every 5 minutes, count the ships in each zone by type and save a sample.
6. Delete events and samples older than 7 days.

**Notifications:** when a ship that enters or leaves is on the zone owner's watchlist, tell them with `notify()` ([6.6](#66-telling-a-user-something)). The bell and the pop-up already exist.

**Chart:** ship counts by type over the last 24 hours, as stacked bars.

Air has a working version of each piece: `server/src/features/air/recorder.js` (the timed job), `sampler.js` (counting) and `notifier.js` in the same folder; `src/features/air/traffic.js` and `components/TrafficChart.jsx` in the browser.

**Done when:** a zone over a busy harbour collects entered and left events, a watched ship crossing it produces a pop-up, and the chart fills in over an hour or so. Start the server well before your demo: history only builds up while it runs.

---

## 9. Member 3: Land

### Your four features

Copied from the requirements document:

| Module | Feature |
|---|---|
| 1 | "Users can view their own live location on the map as a marker with an accuracy circle. A follow mode keeps the map centered on the user as they move, and the current address is displayed." |
| 2 | "Users can view a live road traffic layer around their location showing traffic flow from free-flowing to congested, along with incidents such as accidents, road closures and roadworks. Users can filter incidents by type." |
| 3 | "Users can save places such as home or campus, plan traffic-aware routes between saved places with an estimated travel time, and record, view and delete their own trips with distance and average speed." |
| 3 | "Users can generate an expiring share link that lets others watch their live location in real time, and can revoke the link at any time. Location sharing is opt-in only." |

### Where you are

**Module 1 is built. Continue with [Module 2](#module-2-road-traffic).** Step 1 and "Module 1" below describe what you already have.

### Step 1: put your location on the map

Replace everything in `src/features/land/LandLayer.jsx` with:

```jsx
import { useEffect, useMemo, useState } from 'react'
import { flyTo, useMap } from '../../shared/map/mapContext'
import { EMPTY_COLLECTION, useGeoJsonSource, useMapLayer } from '../../shared/map/mapHooks'
import { useReportStatus } from '../../shared/layers/layerContext'

// Layer settings live outside the component, because useMapLayer reads them only once.
const ACCURACY_LAYER = {
  id: 'land-accuracy',
  type: 'fill',
  source: 'land-me',
  filter: ['==', ['geometry-type'], 'Polygon'],
  paint: { 'fill-color': '#6fc2c9', 'fill-opacity': 0.18 },
}
const ME_LAYER = {
  id: 'land-me',
  type: 'circle',
  source: 'land-me',
  filter: ['==', ['geometry-type'], 'Point'],
  paint: { 'circle-radius': 7, 'circle-color': '#6fc2c9', 'circle-stroke-color': '#ffffff', 'circle-stroke-width': 2 },
}

// A circle with a radius in metres on the ground, so it grows and shrinks with the zoom.
function groundCircle([lng, lat], metres) {
  const ring = Array.from({ length: 65 }, (_, i) => {
    const angle = (i / 64) * 2 * Math.PI
    return [
      lng + (metres * Math.cos(angle)) / (111320 * Math.cos((lat * Math.PI) / 180)),
      lat + (metres * Math.sin(angle)) / 110540,
    ]
  })
  return { type: 'Polygon', coordinates: [ring] }
}

export default function LandLayer() {
  const map = useMap()
  const [position, setPosition] = useState(null) // { lngLat, accuracy }
  const [error, setError] = useState(() => (navigator.geolocation ? '' : 'This browser cannot find your location'))

  useEffect(() => {
    if (!navigator.geolocation) return
    const watch = navigator.geolocation.watchPosition(
      ({ coords }) => {
        setPosition({ lngLat: [coords.longitude, coords.latitude], accuracy: coords.accuracy })
        setError('')
      },
      () => setError('Allow location access to see where you are'),
      { enableHighAccuracy: true },
    )
    return () => navigator.geolocation.clearWatch(watch)
  }, [])

  let state = position ? 'live' : 'loading'
  if (error) state = 'error'
  useReportStatus({ state, message: error })

  const data = useMemo(() => {
    if (!position) return EMPTY_COLLECTION
    const feature = (geometry) => ({ type: 'Feature', geometry, properties: {} })
    return {
      type: 'FeatureCollection',
      features: [
        feature(groundCircle(position.lngLat, position.accuracy)),
        feature({ type: 'Point', coordinates: position.lngLat }),
      ],
    }
  }, [position])

  useGeoJsonSource('land-me', data)
  useMapLayer(ACCURACY_LAYER)
  useMapLayer(ME_LAYER)

  return (
    <article className="card">
      <h2 className="card-title">Your location</h2>
      <p className="card-note">
        {error || (position ? `Accurate to about ${Math.round(position.accuracy)} m` : 'Finding you…')}
      </p>
      {position && (
        <button type="button" className="ghost-button" onClick={() => flyTo(map, position.lngLat, 14)}>
          Show me on the map
        </button>
      )}
    </article>
  )
}
```

**Check:** press Land, allow location access, then "Show me on the map". You see a dot inside a shaded circle.

Two things to know:

- Browsers only share location on `https://` or on `localhost`. Opening your laptop's app from your phone at an address like `http://192.168.…` will not work. The deployed (https) site will.
- Laptops guess from Wi-Fi, so the circle can be large. To pretend to be somewhere else, use Chrome's developer tools: More tools → Sensors → Location.

### Module 1: finish location

1. **Follow mode:** a button that, while on, calls `map.easeTo({ center: position.lngLat })` on each new position. Switch it off when the user drags the map. `src/features/air/useFollow.js` does the same for aircraft.
2. **Address:** use OpenStreetMap's free [Nominatim](https://nominatim.org/release-docs/latest/api/Reverse/) service, **from your server**:

   ```
   https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=23.78&lon=90.41
   ```

   The address is in `display_name`. Make your own route, such as `GET /api/land/address?lat=…&lon=…`.

   Its [usage policy](https://operations.osmfoundation.org/policies/nominatim/) is strict, and breaking it gets you blocked:
   - at most **1 request a second** for the whole app, not per user;
   - send a `User-Agent` header naming the app (for example `student-project/land 1.0`, with nothing personal in it);
   - **keep answers and reuse them** (round the coordinates to 4 decimals and use that as the key);
   - only ask again after the user has moved a meaningful distance, say 50 metres;
   - show "© OpenStreetMap contributors" near the address.

3. Set `defaultOn: true`. Think about whether you want the browser asking for location as soon as the app opens; if not, leave it `false`.

**Done when:** your dot and circle move with you, follow mode works and stops when you drag, and the address shows.

### Module 2: road traffic

Use **[TomTom](https://my.tomtom.com/)**. Sign up (no credit card), create an API key, and add it to `server/.env`:

```
TOMTOM_KEY="your key here"
```

Add an empty `TOMTOM_KEY=""` line to `server/.env.example` so the others know it exists. For the online version it also has to be added in Render's environment settings.

Free allowance per month, when checked:

| What | Free requests |
|---|---|
| Traffic flow map tiles | 200,000 |
| Incident details | 2,500 (about 80 a day) |
| Routing | 20,000 |

TomTom's documentation says new projects should use their newer "Orbis" APIs. The addresses in this guide are the standard ones, still documented when checked. They have **not been tried with a real key**, so first test one request of each kind in your browser, for the area you'll demo in, to make sure there is data there.

#### Traffic flow (the coloured roads)

The key must stay secret, so your server fetches each map tile and passes it on. Create `server/src/features/land/trafficTiles.js` (tested with a stand-in for TomTom):

```js
// Road traffic map tiles from TomTom, passed through our server so the key never reaches
// the browser. Each tile is kept for two minutes, which also saves the free quota.
const KEEP_MS = 2 * 60 * 1000
const MAX_KEPT = 500
const cache = new Map() // "z/x/y" -> { expires, image }

export async function trafficTile(req, res) {
  const { z, x, y } = req.params
  // Only zoomed-in tiles: a zoomed-out map would spend the quota on traffic nobody can see.
  const isTile = [z, x, y].every((n) => /^\d{1,7}$/.test(n)) && Number(z) >= 10 && Number(z) <= 14
  if (!isTile) return res.sendStatus(404)
  if (!process.env.TOMTOM_KEY) return res.status(503).json({ error: 'Traffic is not set up on this server' })

  const tile = `${z}/${x}/${y}`
  let entry = cache.get(tile)
  if (!entry || Date.now() >= entry.expires) {
    try {
      const response = await fetch(
        `https://api.tomtom.com/traffic/map/4/tile/flow/relative0-dark/${tile}.png?key=${process.env.TOMTOM_KEY}`,
        { signal: AbortSignal.timeout(10000) },
      )
      if (!response.ok) throw new Error(`TomTom returned ${response.status}`)
      entry = { expires: Date.now() + KEEP_MS, image: Buffer.from(await response.arrayBuffer()) }
    } catch (error) {
      console.warn(`Traffic tile failed: ${error.message}`)
      return res.status(502).json({ error: 'The traffic data is not answering' })
    }
    cache.delete(tile)
    if (cache.size >= MAX_KEPT) cache.delete(cache.keys().next().value) // drop the oldest
    cache.set(tile, entry)
  }
  res.set('Cache-Control', 'public, max-age=120').type('png').send(entry.image)
}
```

In your `routes.js`:

```js
import { trafficTile } from './trafficTiles.js'

router.get('/traffic/:z/:x/:y', trafficTile)
```

This route is open to visitors who aren't logged in, so anyone who finds your site can use up your free allowance. If that becomes a problem, put `requireLogin` in front of `trafficTile` (traffic then only shows to logged-in users).

In the browser, tiles aren't GeoJSON, so add them with the map directly:

```js
useEffect(() => {
  map.addSource('land-traffic', {
    type: 'raster',
    tiles: [`${window.location.origin}/api/land/traffic/{z}/{x}/{y}`],
    tileSize: 256,
    minzoom: 10,
    maxzoom: 14,
  })
  map.addLayer({ id: 'land-traffic', type: 'raster', source: 'land-traffic', minzoom: 10 })
  return () => {
    try {
      map.removeLayer('land-traffic')
      map.removeSource('land-traffic')
    } catch {
      // the map is already gone
    }
  }
}, [map])
```

Put this **above** your location hooks, so your dot is drawn on top of the traffic. Show a note like "Zoom in to see traffic" when `map.getZoom()` is below 10.

#### Incidents (accidents, closures, roadworks)

[Incident details](https://docs.tomtom.com/traffic-api/documentation/tomtom-maps/traffic-incidents/incident-details), from your server:

```
https://api.tomtom.com/traffic/services/5/incidentDetails
  ?key=KEY
  &bbox=minLon,minLat,maxLon,maxLat
  &fields={incidents{type,geometry{type,coordinates},properties{iconCategory}}}
```

Build it with `new URLSearchParams(...)` so the braces are encoded properly.

`iconCategory`: **1** accident, **8** road closed, **9** road works. Others include 6 traffic jam, 7 lane closed, 11 flooding, 14 broken-down vehicle.

- The box must be **smaller than 10,000 km²**.
- You only get about 80 requests a day. Round the box so nearby views share an answer, **keep each answer for at least 5 minutes**, and only ask when zoomed in.
- Filtering by type happens in the browser: a row of tick boxes that hides categories.

**Done when:** roads near you are coloured by traffic, incidents appear as markers you can click, and the filter hides and shows them.

### Module 3, first feature: places, routes and trips

Tables:

```prisma
// Land: a saved place, such as home or campus.
model LandPlace {
  id        Int      @id @default(autoincrement())
  userId    Int
  user      User     @relation(fields: [userId], references: [id], onDelete: Cascade)
  name      String   @db.VarChar(40)
  latitude  Float
  longitude Float
  createdAt DateTime @default(now())

  @@index([userId])
}

// Land: a recorded trip. Average speed is distance divided by the time between start and end.
model LandTrip {
  id        Int      @id @default(autoincrement())
  userId    Int
  user      User     @relation(fields: [userId], references: [id], onDelete: Cascade)
  startedAt DateTime
  endedAt   DateTime
  distance  Float // metres
  path      String   @db.MediumText // JSON text: [[lng, lat], ...]

  @@index([userId])
}
```

Add `landPlaces LandPlace[]` and `landTrips LandTrip[]` inside `model User`.

| Address | Does |
|---|---|
| `GET`, `POST /api/land/places` | list, save a place |
| `DELETE /api/land/places/:id` | remove it |
| `GET /api/land/route?from=1&to=2` | route between two of your places |
| `GET`, `POST /api/land/trips` | list, save a trip |
| `DELETE /api/land/trips/:id` | delete it |

**Places:** "Save this spot" uses your current location, or let the user click the map. Ask for a name.

**Routes:** your server calls TomTom [routing](https://docs.tomtom.com/routing-api/api-explorer) with traffic switched on. Note that this one takes **latitude first**, unlike the map and the incidents box:

```
https://api.tomtom.com/routing/1/calculateRoute/LAT1,LON1:LAT2,LON2/json?key=KEY&traffic=true
```

The answer should include the distance (`lengthInMeters`), the travel time (`travelTimeInSeconds`), the delay from traffic (`trafficDelayInSeconds`) and the points of the line. **These field names weren't confirmed**, so try a request in TomTom's API explorer and read the real answer before writing the code. Draw the line, and show the travel time and delay.

**Trips:** "Start trip" collects positions; "Stop" saves them.

- Skip poor positions (`accuracy` over about 50 m) and ones less than 10 m from the previous one, or standing still adds fake distance.
- Distance is the sum of the gaps between points (search for "haversine formula").
- Average speed is distance ÷ duration.
- The server accepts at most 100 KB: about 2,000 points. Thin out long trips before sending.
- Recording stops if the page closes, the phone locks, or Land is turned off. Say so on screen.

**Done when:** you can save two places and see a route with a travel time between them, and record a trip, see its distance and average speed in a list, view it on the map and delete it.

### Module 3, second feature: sharing your location

Table:

```prisma
// Land: a share link. Revoking it deletes the row.
model LandShare {
  id        Int       @id @default(autoincrement())
  userId    Int
  user      User      @relation(fields: [userId], references: [id], onDelete: Cascade)
  token     String    @unique @db.VarChar(40) // random, and part of the link
  expiresAt DateTime
  latitude  Float? // the latest position; empty until the first one arrives
  longitude Float?
  accuracy  Float?
  updatedAt DateTime?
  createdAt DateTime  @default(now())

  @@index([userId])
}
```

Add `landShares LandShare[]` inside `model User`.

| Address | Login | Does |
|---|---|---|
| `POST /api/land/shares` | yes | create a link that lasts, say, 1, 4 or 24 hours |
| `GET /api/land/shares` | yes | list your active links |
| `DELETE /api/land/shares/:id` | yes | revoke one |
| `PUT /api/land/shares/location` | yes | send your latest position to your active links |
| `GET /api/land/shared/:token` | **no** | what the viewer sees: the position, or 404 if expired or revoked |

- Make the token unguessable: `crypto.randomBytes(24).toString('base64url')` (from `node:crypto`).
- While sharing, send your position every 10 seconds. The viewer asks every 5 seconds. That is enough for "real time".
- **Opt-in:** nothing is sent until the user presses Share. Show "You're sharing your location" with a Stop button the whole time.
- Check the expiry on the server, every time.

**The one part that needs a shared change:** a viewer opens a link like `https://your-app/?share=TOKEN` without being logged in and with Land possibly switched off. `src/App.jsx` has to switch Land on when the address contains `share`. That's a few lines; make it a small pull request the team reviews. Inside your layer, `new URLSearchParams(window.location.search).get('share')` then tells you to show the viewer screen instead, without asking for the viewer's own location.

**Done when:** you create a link, open it in a private window, see the dot move, revoke it, and the private window says the link has ended.

---

## 10. Shared features

The requirements list these as built together. All of them work, and every module can use them:

| Shared feature | State |
|---|---|
| Profile management (change name, email, password) | Done: the `/account` page |
| Real-time update channel (Socket.IO) | Done: `sendToUser` on the server, `useLive` in the browser. See "Live channel" in [CLAUDE.md](../CLAUDE.md) |
| One notification center for all modules | Done: the bell and the pop-up. See [6.6](#66-telling-a-user-something) |
| Admin screens (manage users, review shared content) | Done: the `/admin` pages. People report problems about Air, Water, Land or their account, and admins answer them |
| Home dashboard combining the three | Done: the `/home` page. [Add your part](#your-part-of-the-home-page) |

---

## 11. Before you push

In the project root:

```sh
npm run lint
npm test         # the tests for browser code: every *.test.js in src/
npm run build
```

In `server/` (MySQL running):

```sh
npm test
```

Then click through it yourself:

- [ ] Your feature works with your button on.
- [ ] Turning your button off removes everything from the map.
- [ ] With all three buttons on, nothing breaks.
- [ ] It's usable at phone width (use the browser's device toolbar).
- [ ] Logged out, anything that needs an account says so.
- [ ] If you added a table, the migration folder is committed.
- [ ] If you added a key, `server/.env.example` lists its name, and `.env` is not committed.

### Where to look

| Question | File |
|---|---|
| How is the whole project laid out? | [CLAUDE.md](../CLAUDE.md) |
| What does each server file do? | [live-edit-guide.md](live-edit-guide.md) |
| How does it go online? | [deploy.md](deploy.md) |
| How did Air do it? | `src/features/air/` and `server/src/features/air/` |
