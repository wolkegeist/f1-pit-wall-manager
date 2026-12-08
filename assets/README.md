# assets/

Graphic resources for the game. Ky uploads artwork here; code reads it from these paths.

| Folder | What goes here | Format |
|---|---|---|
| `banners/` | Screen header banners (Overview, Car, Drivers, R&D…) | `.webp` or `.png`, 1920×320 |
| `cards/` | Card backgrounds (driver card, team card, upgrade card) | `.webp`/`.png`, 2× size of the card |
| `backgrounds/` | Full-screen backgrounds, textures, patterns | `.webp`/`.jpg`, 1920×1080+ |
| `icons/` | UI icons (tyres, flags, status) | `.svg` preferred |
| `cars/` | Car side images per team | `.avif` |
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

From the Fonts tab of <https://turn1visuals.com/f1-2026-assets/>, supplied by Ky as OTF and converted to WOFF2. `colors/tokens.css` has the `@font-face` rules:

| Font on the site | File name | CSS variable |
|---|---|---|
| Formula1 Regular / Italic / Bold / Black | `formula1-regular.woff2`, `formula1-italic.woff2`, `formula1-bold.woff2`, `formula1-black.woff2` | `--font-display` |
| Formula1Wide | `formula1-wide.woff2` | `--font-wide` |
| Formula1-Year (F1YEAR, digits) | `formula1-year.woff2` | `--font-digits` |
| KH Interference Regular / Bold | `kh-interference-regular.woff2`, `kh-interference-bold.woff2` | `--font-tech` |
| KH Interference F1 Regular / Bold | `kh-interference-f1-regular.woff2`, `kh-interference-f1-bold.woff2` | `--font-tech` |
| Northwell / Alt / Clean / Clean Alt | `northwell-regular.woff2`, `northwell-alt-regular.woff2`, `northwell-clean-regular.woff2`, `northwell-clean-alt-regular.woff2` | `--font-script` |

Copyright: Formula1 Display © 2017 Marc Rouault / W+K; KH Interference © 2022 Kurppa Hosk AB; Northwell © 2016 Set Sail Studios. These are commercial/F1-owned typefaces: keep them in this private repo only, not in shared builds. A missing file falls back to Titillium Web / system fonts.

## Team logos (colour)

Colour logos from the same site: source SVGs in `img/teams/svg/<id>.svg`, rendered to `img/teams/<id>.png` (96×96) which the game loads. Mercedes, Audi, Aston Martin and Cadillac are black in the source, so their PNGs are rendered from white versions in `img/teams/svg-dark/` to show on the dark UI; the originals stay in `svg/` for light backgrounds.

## Cars

`cars/<id>-left.avif`: 2026 car side views from the same site (originals). `cars/<id>-left.webp`: trimmed, 1600 px wide, shown on the Car screen.

## Rights

turn1visuals states that the assets it shows are property of Formula 1® and that it is an unofficial fan site.
Keep F1-owned artwork in this private repo and out of public builds or shared links.
