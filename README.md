# Pit Wall F1 Manager

A browser-based Formula 1 team management game set in the 2027 season. You run a team from the pit wall: car performance, drivers, transfer market, budget and cost cap, R&D upgrades, FIA regulations, and live races with tyre and pit strategy.

## Play

No build step. Open `index.html` in a modern browser, or serve the folder:

```sh
python3 -m http.server 8000
# then open http://localhost:8000
```

## Files

| File | What it does |
| --- | --- |
| `index.html` | Game UI and data: overview, management, car, drivers, transfer market, budget/cost cap, R&D, FIA rules, standings |
| `race.js` | Race engine and live race UI (setup, strategy, live map, telemetry, safety car, rain) |
| `tracks.js` | Generated circuit outlines and track data for the 24-round 2027 calendar |
| `i18n.js` | English/Vietnamese UI toggle |
| `build_tracks.py` | Generates `tracks.js` from the f1-circuits GeoJSON |

Regenerate tracks:

```sh
curl -LO https://raw.githubusercontent.com/bacinger/f1-circuits/master/f1-circuits.geojson
python3 build_tracks.py f1-circuits.geojson tracks.js
```

## Bundled images (`img/`)

`img/teams/<teamId>.png` (white team marks, 96 px), `img/drivers/<driverId>.png` (256 px head crops used as avatars) and `img/drivers/full/<driverId>.webp` (full-body cutouts, 1000 px tall) are named by game id. `img/index.js` lists them. The game on `main` does not display them yet: showing them needs the photo upload feature on branch `feature/official-names-photos`, plus a small fallback in `badge()`/`av()` that reads `window.PITWALL_DEFAULT_IMG`.

These files come from the official F1 media site and belong to Formula 1 and the teams. They are kept here for personal use only: keep this repository private and do not publish them with the game. Without the `img/` folder the game falls back to team-colour badges and initials.

## Credits

Circuit geometry is derived from [bacinger/f1-circuits](https://github.com/bacinger/f1-circuits), MIT License, © Tomislav Bacinger.

This is an unofficial fan project. It is not affiliated with Formula 1, the FIA, or any team. Team and driver data is compiled from public reports and is approximate.

## Pit Wall Racer (3D driving game)

A separate 3D racing game lives in [`racer/`](racer/README.md): Free Practice and Race modes on
Bahrain, Monaco, Silverstone and Monza against the 2027 grid, full car setup, keyboard and gamepad
(DS4, Xbox, third-party). Run it with `cd racer && python3 -m http.server 8000`.
