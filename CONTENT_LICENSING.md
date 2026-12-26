# Content and licensing

The WorldLens **code** is MIT-licensed. Data, text and media come from third parties under their own terms. This file records what is used, how, and what WorldLens does to respect each licence.

The maintainer named in the [MIT license](LICENSE) also uses the credit “WorldLens maintainer”. Redistributed copies may use the notice `Copyright (c) 2026 WorldLens maintainer and WorldLens contributors` with the full MIT license text. Third-party data and media remain subject to the terms described below.

## News

- WorldLens stores and shows **headline, publisher, canonical URL, publication time, source country, language** and at most a short (≤600 character) provider snippet. It **never** stores or republishes full articles, never bypasses paywalls and never renders publisher HTML.
- Summaries are short and **derived** (written by WorldLens's AI tier from headlines, labelled as AI-generated), not copied.
- Publisher images (`og:image`/GDELT `socialimage`) are **hotlinked, never cached** (`cachingPermitted: false`), credited to the publisher, and link back to the article. Remove them if a publisher objects.
- GDELT is used as a discovery index under its open-data terms; it is not treated as ground truth.
- Where outlets are based (for outlets outside WorldLens's own publisher list) comes from Wikidata where it knows the outlet's website, else from GDELT's open list of news outlets by country (May 2018), credited on the event card where it is used. GDELT's list is a 2018 snapshot and can be out of date or wrong for an outlet; it says nothing about an outlet's politics.
- Wikidata (CC0) supplies outlet names, types, owners and political alignment statements. See [Political-orientation ratings](#political-orientation-ratings) for the sources and selection rules.
- RSS: WorldLens fetches a fixed list of publisher feeds and stores only the headline, a ≤300-character snippet, the canonical URL, the publisher and the publication time. Links point to the publisher; nothing is republished, no images are copied from RSS, and no feed content is rendered as HTML. Each feed remains the publisher's content under its own terms; those terms were **not** reviewed individually for this build, and a feed can be removed on request.

## DEMO dataset

All demo current events, outlets, headlines and snippets are **fictional and written for this project** (MIT). They are titled `DEMO:`, use `.invalid` URLs, and must never be presented as real reporting.

## Curated historical events

Event titles, dates, coordinates and the short summaries / “why it mattered” texts in `packages/shared/src/data/historical-events.ts` are written by the WorldLens project (MIT) from general historical knowledge, cross-checked against the linked English Wikipedia articles. They are facts restated in our own words, not copied text.

## Wikipedia and Wikimedia Commons

- Wikipedia is linked as “Learn more”. When the summary API is reachable, up to ~420 characters of the article extract are shown with the attribution “From Wikipedia, CC BY-SA 4.0” and a link to the article.
- Lead images are shown **only** if they are hosted on Wikimedia Commons and Commons returns licence metadata. WorldLens displays creator/credit, licence name (+ licence URL when given) and links to the Commons file page. Images are hotlinked (`cachingPermitted: false`). Non-free (“fair use”) images hosted only on en.wikipedia are never displayed.
- Requests identify WorldLens with a User-Agent per the Wikimedia API policy.

## Natural Earth

Country outlines and the populated-places gazetteer are derived from Natural Earth (public domain), pinned to commit `ca96624a56bd078437bca8184e78163e5039ad19`. So are the place names on the globe and the shapes used to mark a place (`apps/web/public/data/places/`, `pnpm data:places`): cities, oceans and seas, lakes, rivers (joined across Natural Earth's numbered stretches and lake centrelines), mountain ranges and peaks, deserts and other landforms, with Natural Earth's own label zoom levels. Modern boundaries are drawn from Natural Earth's land boundary lines at 1:110m, 1:50m and 1:10m (picked by camera altitude) as depicted by Natural Earth (de facto); disputed lines and lines of control are styled DISPUTED.

The present-day ceasefire / control lines in the frontline layer (Korea, Kashmir, Golan, Cyprus, Western Sahara) are Natural Earth's "Line of control" boundary lines. Natural Earth gives only the geometry; their names, start dates and sides are WorldLens metadata in `packages/shared/src/data/frontlines.ts`.

## Front lines of past wars (WorldLens reconstruction)

The fronts that move with the timeline (Eastern Front 1941–45, the Western Front of both world wars, the Sino-Japanese front, Korea and others — `scripts/fronts/`) are **reconstructions computed by WorldLens**, not a dataset of surveyed lines: none exists under an open licence. Each is worked out from a list of places and the dates they changed hands (`packages/shared/src/fronts.ts` explains how). The dates are historical facts compiled for WorldLens from general reference works; each theatre lists Wikipedia articles where they can be checked. They have not been verified one by one against a single source: treat them as accurate to a few days, and the line between places as an interpolation (labelled RECONSTRUCTED in the data and "approximate" in the app and by the assistant). Coordinates come from Wikidata (CC0). The Vichy demarcation line is placed the same way, between towns known to lie on either side of it (about 20 km). Corrections are welcome: a wrong date is one line in a place list.

Where a theatre gives a front's course as a line (the limits of the German advance in Russia, the Rhine, the Alamein line …), the coordinates were sketched for WorldLens from general reference maps and are good to some ten or twenty kilometres; only the demarcation line in France, below, is a surveyed dataset.

Occupations of whole countries with no front worth drawing (Denmark 1940–45, the Channel Islands, Kuwait 1990–91 — `packages/shared/src/data/fronts/occupations.ts`) are WorldLens's own list of dates, each with the Wikipedia article where they can be checked.

The demarcation line between occupied and Vichy France (1940–42) follows the course published by the **Département de l'Ain** as open data — « Ligne de démarcation », data.gouv.fr/datasets/ligne-de-demarcation, **Licence Ouverte / Open Licence 2.0 (Etalab)** — stored in `scripts/fronts/data/demarcation-line.json` (retrieved 2026-11-12). The licence asks for the source and the date of the data to be named, as here.

The shared fallback for clipping fronts to land uses Natural Earth's 1:10m land data (public domain) in `packages/shared/src/data/fronts/land-mask.json` (`pnpm data:land-mask`).

## Detailed present-day land borders

LIVE uses `apps/web/public/data/live-borders/fills.json` for country colours. Below 900 km it also loads the visible line tiles from that directory. This derived database is © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), [Terrae](https://github.com/terraecore/world-administrative-boundaries) and distributed under the [Open Database License 1.0](https://opendatacommons.org/licenses/odbl/1-0/). It is separate from the historical layers. The map credits both sources. Rebuild with `python scripts/build-live-borders.py CACHE_DIRECTORY` using Python 3.11 or newer, Shapely 2 and NumPy. The script downloads and verifies the October 2026 high-detail ADM0 de facto and disputes GeoPackages, selects land lines, flags overlaps with disputed areas and encodes shared edges once, in microdegrees. The fill overview joins simplified shared edges and coasts into rings. At close zoom both adjoining fills replace their shared edge with the visible high-detail line. The OpenStreetMap land mask trims the coastal colours. This is a dated depiction. It does not determine legal sovereignty or continuously track military control.

## OpenStreetMap coastline (ODbL)

Country fills and reconstructed land fronts use [OpenStreetMap land polygons](https://osmdata.openstreetmap.de/data/land-polygons.html) from osmdata.openstreetmap.de. Both derived databases are © OpenStreetMap contributors, available under the [Open Database License 1.0](https://opendatacommons.org/licenses/odbl/1-0/). The map credits the contributors. The separate mask for large lakes (1,000 km² and above) comes from Natural Earth's public-domain 1:10m lakes.

- `pnpm data:land` processes the simplified polygons retrieved on 2026-11-12 into `apps/web/public/data/land/` for distant and regional views.
- `pnpm data:land-detail` runs [the Python builder](scripts/build-detail-land.py) with NumPy and Shapely 2. It uses the full unsplit WGS84 polygons dated 2026-12-16. The resulting `apps/web/public/data/land-detail/` contains the index and close-up cell groups for both LIVE and historical views. Serve each `.bin` as a raw file. The web decoder handles the gzip stream inside it.

## OpenHistoricalMap (CC0)

In historical mode the globe uses [OpenHistoricalMap](https://www.openhistoricalmap.org/) data under CC0 1.0, including country, dependency and occupation records. The bundled snapshot was retrieved on 15 October 2026. The [build](scripts/build-ohm-borders.ts) preserves small closed outlines and uses a Natural Earth 1:10 million land mask to distinguish inland borders from coastlines and maritime limits. Additional small boundary rings were retrieved from OpenHistoricalMap and stored in the detailed tiles. LIVE uses Natural Earth and the Terrae detail tiles described above. The API fallback and assistant use the historical-basemaps snapshots described below.

The [corrections](scripts/lib/ohm-patches.ts) adjust dates and reconstruct missing boundaries using neighbouring or successive OpenHistoricalMap outlines. They include provisional civil boundaries after the First World War and separate wartime administration from movement of the Eastern Front. These WorldLens additions are released under CC0. `polities.json` records changes in `patches` and identifies temporary background fills in `carriedNotes`. The [border audit](BORDER_AUDIT.md) explains what is checked, the limits of the source material and how to reproduce the comparisons. No historical-basemaps geometry is included in the corrections.

### Flags of historical countries

Clicking or searching a country shows the flag Wikidata records as in use on the selected date (property P41 with its start/end qualifiers, or the years in the flag's file name when a statement has none; when the item is a period of a state — "Fascist Italy" — the flag of the state it is part of, replaces or follows, named as such; an undated flag is never shown for a date before its dated flags end; with nothing in use that day, the nearest flag within five years is shown with its own dates, otherwise none), with the country's description, capital and English Wikipedia article (`apps/web/public/data/ohm/flags.json`, built by `pnpm data:flags`; Wikidata is CC0). The flag images are hotlinked from Wikimedia Commons — most are public domain — and each links to its Commons file page. Historical flags, including those of Nazi Germany and the Soviet Union, are shown unaltered as historical documentation. Which country a selection moves to when the date changes (predecessors, successors, the same country under another name) comes from Wikidata succession statements (`apps/web/public/data/ohm/succession.json`, `pnpm data:succession`; CC0).

## Wikidata (CC0)

The battle layer (`packages/shared/src/data/battles.json`, built by `pnpm data:battles`) holds battles, sieges, naval battles and offensives since 1800 from Wikidata: labels, descriptions, dates, coordinates, participants, locations and "part of" links. Wikidata's structured data is CC0 1.0, so no attribution is legally required; every record still links its Wikidata item, and to the English Wikipedia article when one exists (shown under that article's CC BY-SA 4.0 terms, as above). Records carry `provenance.provider = 'wikidata'`. WorldLens corrects some dates using the linked Wikipedia article or a separate reference such as the National Park Service or the U.S. Army. `DATE_OVERRIDES` in `scripts/build-battles.ts` records each reason and any additional citation. These are factual dates. Each affected record includes the reason in its provenance note and the source in its references. The dated action notes in `dateReviews` cite the evidence for incomplete events. The location and conflict corrections in `battle-positions.ts` preserve the original Wikidata values in the snapshot and add references for other sources. Local display intervals in `data/fronts/battle-windows.json` include both WorldLens estimates for the map and separately documented days of action.

## historical-basemaps (GPL-3.0)

Historical border snapshots come from [aourednik/historical-basemaps](https://github.com/aourednik/historical-basemaps) (GPL-3.0), pinned to commit `da7a4b735ecef70aebdc9c73e409d8a2500d50f3`. To keep licences separate, the data is **not vendored** in this repository: the API fetches the pinned files at runtime (jsDelivr) and may cache simplified derivatives (optionally in R2). Derivatives remain GPL-3.0. The UI cites the dataset and snapshot year for every border view. The maps are explicitly work-in-progress, so WorldLens labels them APPROXIMATE.

`pnpm data:fetch-basemaps` downloads them into the git-ignored `apps/web/public/vendor/` for offline development, with a licence notice.

## OpenStreetMap (ODbL): city boundaries

A marked city's boundary, and the name and position of a city the globe's own names do not have, come from OpenStreetMap through Nominatim when `CITY_BOUNDARIES_ENABLED=true` (PROVIDERS.md). © OpenStreetMap contributors, [Open Database License 1.0](https://opendatacommons.org/licenses/odbl/1-0/); see https://www.openstreetmap.org/copyright.

- Shown with "Marked city © OpenStreetMap contributors", linked to that page, in the globe's credits for as long as such a mark is on the globe; the API's answer carries the attribution, the licence and the link.
- Fetched one city at a time, when the assistant marks it. Answers are held in the server's memory for a time (a week; a month at most) so the same city is not asked for again — a cache, not a collection: nothing is stored, and boundaries are never fetched ahead or in bulk. Keeping them for good (a database of city boundaries) would be a derivative database under the ODbL, with its duties.
- The boundaries are simplified before they are drawn (outer limits, nearby parts, no limits far out at sea, at most 3,000 points): a produced work from OpenStreetMap data, not the data.
- `apps/api/src/providers/__fixtures__/nominatim/` holds 15 trimmed answers of the public server, for tests: small extracts of OpenStreetMap data under the same licence (see the README there).

## Imagery and terrain

- MapTiler satellite imagery and terrain: shown with “© MapTiler © OpenStreetMap contributors” attribution in the globe credits; use is governed by your MapTiler plan.
- Natural Earth II raster (bundled with CesiumJS) is public domain.
- The link-preview picture (`apps/web/public/og-image.png`, shown by LinkedIn, WhatsApp and others) is a render of the globe with that Natural Earth II raster only (no MapTiler imagery, no night lights), so it needs no credit line. One made from MapTiler imagery would need MapTiler's attribution on the picture itself.
- City lights on the night side: NASA GIBS “VIIRS_Night_Lights” (Suomi NPP VIIRS, 2016 composite), loaded at runtime from `gibs.earthdata.nasa.gov` with no key. NASA imagery is not copyrighted; GIBS asks for acknowledgement, given in the globe credits (“Night lights: NASA GIBS / VIIRS (2016)”). The app recolours the grey tiles to a warm lamp colour and, for past dates, thins them out (none before 1880) — it is an illustration of when electric lighting spread, not historical data.
- CesiumJS is Apache-2.0; its credit display is kept.

## Political-orientation ratings

For politically relevant coverage, the event card and assistant show the publisher's position with its source, method, confidence and check date. A current publisher profile can differ from a past editorial position. These labels say nothing about whether a claim is true.

1. A documented, non-illustrative profile in `source_profiles` has priority. Only import data that can be redistributed under its terms.
2. Wikidata (CC0) provides political alignment statements. Only agreeing positions on the spectrum count. Confidence is low, or medium when a statement cites a source. Run `pnpm data:publishers --ratings-only` to rebuild the local fallback from the checked-in directory.
3. For publishers without a position above, `apps/api/src/data/newspaper-positions.ts` maps cited newspaper infobox positions to the app's categories by Wikidata ID. That table is adapted from English Wikipedia contributors under [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/) and is distributed under the same licence. Each entry links to its permanent revision and contributor history in the publisher row. Confidence is low.
4. [Crosswire (crosswire.online)](https://crosswire.online/data), news outlet directory, [2 December 2026 edition](https://crosswire.online/data/archive/outlets-2026-12-02.json), [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Run `node scripts/import-crosswire.mjs` to extract domain, outlet ID and approximate Left or Right comparison for exact homepage hosts. WorldLens gives this fallback low confidence. [Crosswire's methodology](https://crosswire.online/methodology) compares outlets within each country and includes unknowns under Center, so WorldLens omits that category from this import.

Without evidence the publisher stays `UNRATED`. Fictional demo outlets have illustrative ratings.

### Story framing

For automatic political framing estimates, only eligible stories are sent to the configured provider. WorldLens can send it one headline per publisher from up to four publishers, with up to 280 characters of each available snippet. Archived news uses titles explicitly cited by Wikipedia. If no usable headline is available, the sample is the Wikipedia event summary or the live story title. The card identifies the source of the quoted wording.

An estimate describes only the sampled language. A short quote can miss context, and Center can mean the direction is unclear. The local rule recognises a small set of English advocacy phrases in text labelled as opinion, editorial or commentary. It defaults to Center with low confidence.

## Humanitarian organisations

Organisations such as IFRC, UNICEF and ReliefWeb (UN OCHA) are **linked for information only**. WorldLens does not process donations to them, is not affiliated with them and does not use their logos. The PayPal payee in this build is a **sandbox demo merchant**, not a charity.
