# assets/

Graphic resources for the game. Ky uploads artwork here; code reads it from these paths.

| Folder | What goes here | Format |
|---|---|---|
| `banners/` | Screen header banners (Overview, Car, Drivers, R&D…) | `.webp` or `.png`, 1920×320 |
| `cards/` | Card backgrounds (driver card, team card, upgrade card) | `.webp`/`.png`, 2× size of the card |
| `backgrounds/` | Full-screen backgrounds, textures, patterns | `.webp`/`.jpg`, 1920×1080+ |
| `icons/` | UI icons (tyres, flags, status) | `.svg` preferred |
| `fonts/` | Font files you hold a licence for | `.woff2` |
| `colors/` | Colour tokens: `teams.json` (data) and `tokens.css` (CSS variables) | — |

## Naming

- lowercase, hyphens, no spaces: `<screen-or-thing>[-<team>][-<variant>].<ext>`
- team ids are the game's: `mer fer rbr mcl rb alp has aud wil amr cad`
- examples: `banners/overview.webp`, `banners/rd-dark.webp`, `cards/driver-rbr.webp`, `cards/driver-default.webp`, `backgrounds/pitwall-night.jpg`
- `-default` is the fallback when there is no team-specific file.

## Colours

`colors/teams.json` holds one primary colour per team from
<https://turn1visuals.com/f1-2026-assets/>. The game's `TEAMS[].col` in `index.html` uses the same values.

## Fonts

turn1visuals lists fonts under a "Fonts" tab that is rendered in the browser; the names were not captured yet.
F1's own typeface (Formula1 Display family) is proprietary to Formula One and is not licensed for redistribution,
so its files are not committed. `tokens.css` names it first in `--font-display` so it is used if installed locally,
then falls back to Titillium Web (SIL Open Font License) and system fonts.
Only add font files to `fonts/` whose licence allows bundling (e.g. OFL), and note the licence next to the file.

## Rights

turn1visuals states that the assets it shows are property of Formula 1® and that it is an unofficial fan site.
Keep F1-owned artwork in this private repo and out of public builds or shared links.
