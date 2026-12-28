<div align="center">

# Earth Pulse

**Live aircraft, ships and your own location on one 3D globe.**

### [Visit the live site →](https://earth-pulse-b4fx.onrender.com)

![React](https://img.shields.io/badge/React-20232A?logo=react&logoColor=61DAFB)
![MapLibre](https://img.shields.io/badge/MapLibre_GL-396CB2?logo=maplibre&logoColor=white)
![Express](https://img.shields.io/badge/Express-000000?logo=express&logoColor=white)
![Prisma](https://img.shields.io/badge/Prisma-2D3748?logo=prisma&logoColor=white)
![MySQL](https://img.shields.io/badge/MySQL-4479A1?logo=mysql&logoColor=white)
![Socket.IO](https://img.shields.io/badge/Socket.IO-010101?logo=socketdotio&logoColor=white)

<a href="https://earth-pulse-b4fx.onrender.com"><img src="docs/screenshot.jpg" alt="Earth Pulse showing live aircraft over Bangladesh with flight details in side panels" width="100%"></a>

</div>

The live site runs on Render's free plan, so the first visit after a quiet period can take about a minute while the server wakes up.

## What it does

- **Live map:** aircraft from public ADS-B feeds, rotated by heading and coloured by altitude
- **Search and follow:** find a flight by callsign, ICAO address or registration and keep the camera on it
- **Watchlist:** save aircraft with nicknames, notes and tags
- **Replay:** see where a watched aircraft has been
- **Traffic charts:** counts by altitude band for areas you save
- **Live ship positions:** AIS vessels shown on the globe with type colours and reported voyage details
- **Your location:** where you are, with its accuracy and address, and a mode that keeps the map on you
- **Home page:** what every layer is doing, your aircraft, the traffic in your areas and your latest notifications
- **Notifications:** a bell and a pop-up, for example when a watched aircraft becomes active
- **Accounts:** change your name, email or password, log out other devices, delete your account
- **Admin pages:** manage accounts, answer problem reports and send everyone a message

## How it's built

```
React + MapLibre  ──/api──────▶  Express  ──▶  public ADS-B, AIS and address services
        ▲                           │
        └──────── Socket.IO ────────┤
          "something changed"       └──▶  Prisma ──▶  MySQL
```

- The server remembers each feed answer for a few seconds, so visitors looking at the same region share one upstream request.
- Each map layer (Air, Water, Land) is a self-contained module that registers itself with the shared map.
- Background jobs record watched aircraft once a minute and count regional traffic every five minutes.
- Over Socket.IO the server only says that something changed. The page then asks the normal API for it, so there is one place that decides who may see what.
- There are two kinds of users. Everyone who signs up is a user; an admin can make someone else an admin. The server checks the role on every admin request.

## Team

A three-person project for CSE471. The Air module and the shared foundation (map, accounts, layer system) are by [@sajirhtml](https://github.com/sajirhtml). The Water and Land modules are owned by the other two members.

The Water layer reads live position snapshots and selected-vessel details from [Open Waters AIS](https://openwaters.io/api/ais/). Position data refreshes for the visible area every 15 seconds; AIS may omit destination or type until a vessel reports it.

## Run it locally

You need Node.js 24+ and MySQL (XAMPP works).

```sh
git clone https://github.com/sajirhtml/earth-pulse.git
cd earth-pulse
npm install

cd server
npm install
cp .env.example .env        # then fill it in
npm run db:setup            # creates the database, its tables and the admin account
npm run dev                 # API on http://localhost:3000
```

Start MySQL before `npm run db:setup`. The admin account uses `ADMIN_EMAIL` and `ADMIN_PASSWORD` from your `.env`. The command is safe to run again: it only adds tables and changes you don't have yet, and keeps your data.

In a second terminal, from the project folder:

```sh
npm run dev                 # website on http://localhost:5173
```

## Tests

```sh
npm test                    # the app's own logic
cd server && npm test       # the API; needs MySQL running, uses its own test database
```

## Docs

| Guide | For |
|---|---|
| [How the code works](docs/live-edit-guide.md) | Understanding and changing the app |
| [Deploying](docs/deploy.md) | Putting it online for free |
| [Water and Land guide](docs/water-and-land-guide.md) | Teammates building the other modules |
| [Team plan](docs/team-plan.md) | The original plan and conventions |
