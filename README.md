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

Team names follow the FIA 2026 entry list. Driver photos and team logos are not bundled: upload your own on the Team management screen (stored only in your browser's localStorage, resized to 160 px).
| `build_tracks.py` | Generates `tracks.js` from the f1-circuits GeoJSON |

Regenerate tracks:

```sh
curl -LO https://raw.githubusercontent.com/bacinger/f1-circuits/master/f1-circuits.geojson
python3 build_tracks.py f1-circuits.geojson tracks.js
```

## Credits

Circuit geometry is derived from [bacinger/f1-circuits](https://github.com/bacinger/f1-circuits), MIT License, © Tomislav Bacinger.

This is an unofficial fan project. It is not affiliated with Formula 1, the FIA, or any team. Team and driver data is compiled from public reports and is approximate.
