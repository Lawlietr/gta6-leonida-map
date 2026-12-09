
# GTAVI-MAPS — GTA 6 Leonida Interactive Map

A fan-made interactive map site for GTA 6 (set in Leonida): includes all items/locations, Traditional Chinese names, an interactive map, and search functionality. Static site, non-commercial, no login required.

## Online Locations

| Role | URL |
| --- | --- |
| Official Site | https://maps-gtavi.lawatch.dpdns.org |
| Official Site (Second Domain) | https://maps-gtavi.avpclub.uk |
| Test Site | https://dev-maps-gtavi.lawatch.dpdns.org |

The map version is displayed below the sidebar header in the format `0.1.0+mmddhhmmyy` (Semver + build date, hour+minute).

## Features

- All location-level items (approximately 10,000 points): search (in Chinese/English/by region), category filtering (three-state toggle for groups, single-item toggle), and location info cards.
- Traditional Chinese names correspond to the Traditional Chinese version of the game; includes a spot-check verification tool (audit.html) and sampling acceptance checks.
- Registration/Verification: no login required; uses localStorage plus export/import code for cross-browser restoration. Snapshots are subject to a versioning policy: old code versions are always accepted (with automatic migration), while future code versions are explicitly rejected.
- Custom Points of Interest: create your own points (purple pins, 20 icon types × 27 colors, name limit of 60 characters / note limit of 200 characters, up to 500 total); group list in the sidebar; shareable links with `?cs=` that include the full card content.
- Right-click menu: share these coordinates (blue temporary pin + card with `?at=`), create a custom point of interest here, or find nearby landmarks within 100 meters (circle + list, with jump-to-list-item functionality).
- Map: OpenLayers; daytime tiles from z0–z5, with overzooming to z8; day/night toggle; mission list (checkable progress for main/side quests).

## Preview

![Map home](assets/readme/home.png)
![Landmark info card](assets/readme/card.png)
![Night mode](assets/readme/night.png)

## Tech Stack

- Pure HTML/JS + OpenLayers (vendor/ol.js), a front-end with no frameworks and no build process.
- Static site; deployment target is Cloudflare Workers static assets (Pages-on-Workers).
- Data pipeline located in `scripts/`: upstream snapshots, tile/photo scraping, normalization, merging verification results, and favicon generation.

## Data Sources and Licenses

- "GTA VI Landmarks Data" and "GTA VI Map Tiles" from gtadb.org, under CC BY 4.0. Attribution is recommended as follows:
  - GTA VI Landmarks Data (CC BY 4.0) — https://map.gtadb.org
  - GTA VI Map Tiles (CC BY 4.0) — https://map.gtadb.org
  - Access method: use `git sparse-checkout` on the official repo (as officially requested, do not scrape the live site).
- Traditional Chinese translations: from oplay.cc (consistent with the in-game Traditional Chinese version; approved for use on 2026-12-06). Marked as "unverified" initially, then changed to "verified" after spot-check verification.
- Photos: in-game and real-world photos from gtadb.org (CC BY 4.0).
- Official materials from Rockstar Games/Take-Two (artwork, logos, cover art): not used and not licensed.
- Descriptive text and category names: self-created.

## License

- Code: MIT (see `LICENSE`).
- The data layer is not covered by the MIT license: gtadb data/tiles are CC BY 4.0 (attribution required); see the exclusions in `LICENSE` and `doc/data-strategy.md` for custom reference layers.
- Non-commercial: a decision by the site operators, unrelated to the licenses.

## Development

- Branch workflow: new features are developed on the `testing` branch → deployed to the test site via `scripts/deploy_test.sh` for verification → merged back into `main` → deployed to the official site (both domains coexist).
- Snapshot compatibility policy: `SNAP_VER` (currently v4); increment the version number and add migration logic when changing the format.
- UI copy and documentation use Traditional Chinese (Taiwanese terminology).

## Disclaimer

This is a fan-made interactive map and is not affiliated with or endorsed by Rockstar Games/Take-Two. All GTA 6-related materials are the property of their respective rights holders.