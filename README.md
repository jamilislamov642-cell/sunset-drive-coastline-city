# Sunset Drive: Coastline City

<p align="center">
  <img src="docs/screenshots/title-screen.png" alt="Sunset Drive: Coastline City title screen" width="920">
</p>

<p align="center">
  <strong>A neon coastal open-world driving sandbox built with Three.js.</strong><br>
  Cruise the city, chase contracts, discover hidden garages, and make the coast yours.
</p>

<p align="center">
  <a href="https://sunsetdrive-khatlngy.manus.game"><strong>Play the game now</strong></a>
  ·
  <a href="https://sunsetdrive-khatlngy.manus.game">Manus preview</a>
  ·
  <a href="#features">Features</a>
  ·
  <a href="#controls">Controls</a>
  ·
  <a href="#development">Development</a>
</p>

<p align="center">
  <img src="https://img.shields.io/badge/engine-Three.js-111827?style=for-the-badge&logo=three.js&logoColor=white" alt="Three.js">
  <img src="https://img.shields.io/badge/build-Vite-646CFF?style=for-the-badge&logo=vite&logoColor=white" alt="Vite">
  <img src="https://img.shields.io/badge/language-TypeScript-3178C6?style=for-the-badge&logo=typescript&logoColor=white" alt="TypeScript">
  <img src="https://img.shields.io/badge/status-playable-FF8A65?style=for-the-badge" alt="Playable">
</p>

> **Sunset Drive** is an original fictional game. It takes inspiration from Southern California coastal cities without using GTA, Los Angeles, Los Santos, or other existing game-world names or assets.

## The pitch

The sun is dropping behind the skyline. Downtown is glowing, the marina is alive, and the airport is sending silver aircraft across the horizon. You are the newest driver in Coastline City: pick a ride, take a contract, cut through the districts, and build your cash while you explore a city made for getting lost in.

This is a browser-playable 3D action-driving sandbox focused on atmosphere, movement, and discovery. It is designed to feel like the opening slice of a much larger open-world game: a compact but dense coastal city with recognizable districts, mission routes, interactable vehicles, garages, markets, and a strong neon-sunset identity.

## Features

### A city with a coastline

- Downtown towers, residential streets, industrial blocks, marina piers, beach frontage, and an airport district.
- Procedural buildings with layered facades, windows, neon accents, sidewalks, street markings, palms, markets, and landmarks.
- A moving world: pedestrians, traffic-ready vehicles, boats at the waterfront, and passenger planes crossing the sky.
- District-aware HUD and minimap so the city feels navigable instead of decorative.

### Drive, walk, and explore

- Seamless third-person movement between on-foot exploration and vehicle gameplay.
- Drivable performance coupe with responsive acceleration, steering, speed feedback, and engine audio.
- Bluewater Skiff for a change of pace on the coast.
- Enter and exit vehicles with a single interaction key.
- Coastline Customs vehicle workshop and a Random Garage hidden inside the city.
- **Velvet Tide**, a fictional adult-only nightlife lounge with a neon facade, bouncer silhouettes, animated lighting, and a discoverable entrance.

### Missions with momentum

- **Neon Courier** — find the route, reach the marker, and deliver the contract.
- **Ghost Ride** — take the city by night and keep moving.
- **Bluewater Drop** — leave the streets behind and complete a waterfront handoff.
- Mission markers, route progress, rewards, cash, checkpoints, and completion feedback.

### A complete game shell

- Cinematic title screen and opening camera path.
- Responsive HUD with active contract card, speed, cash, district, vehicle state, and minimap.
- Pause/resume flow, mission state, reward tracking, and results feedback.
- Original generated music, engine revs, tire skid, mission ping, and workshop ambience.
- Graceful procedural fallbacks keep the game playable even when optional managed assets are unavailable.

## Screenshots

<p align="center">
  <img src="docs/screenshots/gameplay.png" alt="Exploring Coastline City on foot" width="48%">
  <img src="docs/screenshots/mission.png" alt="Driving toward an active mission marker" width="48%">
</p>

<p align="center">
  <img src="docs/screenshots/pause.png" alt="Sunset Drive pause screen" width="48%">
  <img src="docs/screenshots/title-screen.png" alt="Sunset Drive title screen" width="48%">
</p>

<p align="center">
  <img src="docs/screenshots/city-map.png" alt="Full Coastline City map overlay" width="78%">
</p>

## Play from GitHub

The repository includes a self-contained production build under `docs/game/`, a polished launch page under `docs/`, and a GitHub Actions workflow under `.github/workflows/pages.yml`.

**[Play the working hosted preview now](https://sunsetdrive-khatlngy.manus.game)**

To activate the GitHub Pages mirror, open **Settings → Pages**, choose **GitHub Actions** as the source, and save. GitHub does not allow the current account connector to create that repository setting through the API, which is why the Pages URL initially returned 404.

In the game, press `M` or choose **OPEN CITY MAP** to see the island layout, districts, contracts, landmarks, and venue markers.

## Controls

| Action | Keyboard |
| --- | --- |
| Move / drive | `W` `A` `S` `D` |
| Interact / enter / exit | `E` |
| Sprint | `Shift` |
| Pause / resume | `Esc` |

Start on foot, walk toward a nearby vehicle, and press `E` to take the wheel. Follow the amber mission marker to begin a contract, then reach the glowing destination ring to complete it.

## Run locally

Requirements: Node.js 20+ and pnpm.

```bash
git clone https://github.com/jamilislamov642-cell/sunset-drive-coastline-city.git
cd sunset-drive-coastline-city
pnpm install
pnpm dev
```

Open the local URL printed by Vite, usually `http://localhost:5173`.

### Useful commands

```bash
pnpm build   # typecheck, restore managed assets, and create a production build
pnpm smoke   # headless browser smoke test with gameplay screenshots
pnpm preview # preview the production build locally
```

## Project map

```text
src/
├── game/game.ts        # city generation, vehicles, boats, aircraft, missions, camera
├── main.ts             # boot flow, HUD updates, minimap, audio, pause/resume
└── styles/main.css     # title screen, HUD, mission card, overlays, responsive layout
assets/
├── audio/              # generated music and sound cues, restored from the asset manifest
├── models/             # hero coupe model, restored from the asset manifest
└── share/              # favicon and social preview artwork
scripts/
└── smoke.mjs           # adapted Playwright gameplay verification
```

## Development

Sunset Drive is built as an offline-first single-player experience with Three.js, TypeScript, and Vite. The world is assembled procedurally at runtime so the project stays compact while still creating a city with multiple districts and a strong sense of scale. Managed generated assets are registered through `assets.lock.json` and restored during development/build rather than committed as opaque binary blobs.

The project intentionally favors a stable playable loop over a giant loading pipeline: start instantly, explore immediately, and keep the city responsive in a browser tab.

## Roadmap ideas

- More vehicle classes and deeper handling differences.
- Expanded interiors for Coastline Customs, markets, and garages.
- More mission chains with branching rewards.
- Pedestrian schedules, traffic behavior, and ambient events.
- Save slots and a persistent local garage.
- Optional leaderboard service for timed routes.

## Credits

Built with [Three.js](https://threejs.org/), [Vite](https://vitejs.dev/), [TypeScript](https://www.typescriptlang.org/), and [Rapier](https://rapier.rs/).

Original game concept, fictional world, UI, procedural city, generated visuals, and audio created for **Sunset Drive: Coastline City**.

## License

No open-source license has been selected yet. All original game code, artwork, audio, and branding remain reserved by the project owner unless a license is added to this repository.
