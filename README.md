# Pflanzenmonitor Plus Card

[![Marketplace Custom](https://img.shields.io/badge/Marketplace-Custom-41BDF5.svg)](https://hacs.xyz/docs/faq/custom_repositories)
[![GitHub release](https://img.shields.io/github/v/release/jpbede/pflanzenmonitor-plus-card)](https://github.com/jpbede/pflanzenmonitor-plus-card/releases/latest)
[![CI](https://github.com/jpbede/pflanzenmonitor-plus-card/actions/workflows/ci.yml/badge.svg)](https://github.com/jpbede/pflanzenmonitor-plus-card/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](LICENSE)

A Lovelace card for the [Pflanzenmonitor Plus](https://github.com/SH1FT-W/pflanzenmonitor-plus) integration. Pick a plant and the card shows:

![Two plant cards: a Monstera with moisture too low and VPD too high shown as red problem bars above small reading tiles, and a healthy basil with just two tiles](docs/screenshots/default.png)

- **Status**: picture, species and a badge: *OK*, *N issues*, or *No reading*.
- **Watering forecast**, right under the name: *Next watering: in X days*, when the plant was last watered, and a hint while the forecast is still learning. Hover for the due date.
- **Problems first**: each reading that is too low or too high gets a full bar showing how far off it is ("6 % below min") and the plant's limits. The green band is the min–max limit, and the dot is the current value. Light uses a log scale. Daily light shows yesterday's sum, because that is what the integration checks.
- **Everything else** sits in one row of small tiles (value plus a slim limit bar). A healthy plant is a small card.

It also ships a **section strategy** that fills a dashboard section with one card per plant. English and German.

## Requirements

- Home Assistant **2026.9** or newer (the section strategy needs **2026.11** or newer).
- The [Pflanzenmonitor Plus](https://github.com/SH1FT-W/pflanzenmonitor-plus) integration, set up with at least one plant.

## Install

### Marketplace (recommended)

[![Open your Home Assistant instance and open this repository in the Marketplace.](https://my.home-assistant.io/badges/hacs_repository.svg)](https://my.home-assistant.io/redirect/hacs_repository/?owner=jpbede&repository=pflanzenmonitor-plus-card&category=plugin)

Or by hand: in the Marketplace, open the menu > **Custom repositories**, add `https://github.com/jpbede/pflanzenmonitor-plus-card` with type **Dashboard**, then download **Pflanzenmonitor Plus Card** and reload the browser. The Marketplace adds the dashboard resource for you.

### Manual

1. Download `pflanzenmonitor-plus-card.js` from the [latest release](https://github.com/jpbede/pflanzenmonitor-plus-card/releases/latest).
2. Copy it to `/config/www/`.
3. Under **Settings > Dashboards > ⋮ > Resources**, add `/local/pflanzenmonitor-plus-card.js` as a **JavaScript module**.
4. Reload the browser.

## Configure

Add the card from the card picker (**Pflanzenmonitor Plus Card**) and choose the plant. The card finds all the plant's entities on its device by itself, so everything can be set in the visual editor.

```yaml
type: custom:pflanzenmonitor-plus-card
device: 0123456789abcdef0123456789abcdef
name:
  - type: area
  - type: device
measurements:
  - moisture
  - illuminance
  - temperature
```

| Option | Default | Description |
| --- | --- | --- |
| `device` | *required* | The plant's device id. |
| `name` | device name | Plain text (`name: My Monstera`) or a list of name parts like the tile card: `area`, `device`, `floor`, `entity` or `{ type: text, text: … }`. `[area, device]` gives *Living room Monstera*. |
| `layout` | `default` | `default` (problems first) or `simple` (one tile, see below). |
| `compact` | `false` | Small tiles only, no problem bars. |
| `show_forecast` | `true` | Show the watering forecast. |
| `measurements` | all | Limit and order the readings. Any of `moisture`, `conductivity`, `temperature`, `humidity`, `co2`, `soil_temperature`, `illuminance`, `dli`, `vpd`. Only measurements the plant has sensors for are shown. |

**Simple layout** (`layout: simple`) turns the card into a tile: picture, name, one status line (*All good*, or what is off, such as *Moisture too low · VPD too high*) and a watering pill (*in 3 days*, orange when due). Hover the pill for the due date and when the plant was last watered. Tap the tile for the plant's details. On very narrow cards the pill shows only its icon. `compact` has no effect here.

![Simple layout: one-line tiles for three plants, each with a status line and a watering pill](docs/screenshots/simple.png)

**Compact mode** (`compact: true`) shrinks the card for dense dashboards. It uses a smaller picture, drops the species, and shows every reading as a small tile, with out-of-range tiles in red and listed first. Hover a tile for details.

![Compact mode: the same two plants with every reading as a small tile, out-of-range ones in red](docs/screenshots/compact.png)

Click (or focus and press Enter on) the header, a bar or the forecast to open the entity's more-info dialog.

## Section strategy

Home Assistant 2026.11 and newer can fill a whole dashboard section automatically. The same JS file registers **Plants (Pflanzenmonitor Plus)**: in a sections view, choose **Add section > Automatic section > Community sections**. It adds a heading and one card per plant, sorted by name. New plants appear by themselves.

```yaml
views:
  - type: sections
    sections:
      - strategy:
          type: custom:pflanzenmonitor-plus
          area: living_room
          title: Indoor jungle
          layout: simple
```

| Option | Default | Description |
| --- | --- | --- |
| `area` | all areas | Only plants in this area. The heading then defaults to the area name. |
| `title` | *Plants* / area name | Section heading. |
| `name` | device name | Name for every card, same format as the card's `name`. |
| `layout` | `default` | Layout for every card. |
| `compact` | `false` | Compact cards. |
| `show_forecast` | `true` | Show the watering forecast. |

## Troubleshooting

- **"Custom element doesn't exist: pflanzenmonitor-plus-card"**: the resource is missing or the browser has an old copy. Check the resource under **Settings > Dashboards > Resources**, then hard-reload (or clear the app cache in the companion app).
- **Which version is loaded?** Open the browser console: the card logs `PFLANZENMONITOR-PLUS-CARD <version>`.
- **The card is empty or shows no readings**: choose a plant in the editor, and check that the plant's sensors in Pflanzenmonitor Plus have a state.
- **The strategy is missing from *Community sections***: it needs Home Assistant 2026.11 or newer.

Found a bug? [Open an issue](https://github.com/jpbede/pflanzenmonitor-plus-card/issues).

## Develop

Needs Node.js 22.

```bash
npm install
npm run build        # dist/pflanzenmonitor-plus-card.js
npm run watch        # rebuild on change
npm run typecheck
```

The demo page renders mock plants from the built file, so run `npm run build` first:

```bash
python3 -m http.server 8765
```

Then open <http://localhost:8765/demo/>. URL parameters, combinable: `dark`, `lang=de`, `simple` (simple layout), `full` (non-compact strategy cards), `area=<id>`, `areaname` (area + device names), for example `?dark&lang=de&simple`.

`?shot=default`, `?shot=simple` or `?shot=compact` shows only the cards used for the README screenshots, on a fixed 760 px grid. To regenerate them (macOS, Chrome; heights are the content height in CSS pixels):

```bash
for s in default:374 simple:168 compact:203; do
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" --headless --hide-scrollbars \
    --force-device-scale-factor=2 --virtual-time-budget=8000 --window-size=800,${s#*:} \
    --screenshot=docs/screenshots/${s%%:*}.png "http://localhost:8765/demo/?shot=${s%%:*}"
done
```

## Releasing

1. Merge pull requests into `main`. [Release Drafter](.github/release-drafter.yml) collects them into a draft release and picks the next version from the labels (`breaking-change` = major, `feature`/`enhancement` = minor, anything else = patch). Branch names and conventional-commit PR titles (`feat:`, `fix:`, `docs:`, `chore:`) are labelled automatically.
2. Publish the draft release on GitHub.
3. The [release workflow](.github/workflows/release.yml) sets the version from the tag, builds the card and attaches `pflanzenmonitor-plus-card.js` to the release. The Marketplace picks it up from there.

## License

[MIT](LICENSE) © Jan-Philipp Benecke
