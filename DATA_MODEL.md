# Data model

Runtime shapes are defined once in `packages/shared/src/schemas.ts` (Zod). The PostgreSQL + PostGIS schema lives in `db/migrations/` (hosted on Neon, see [Migrations](#migrations)) and is smoke-tested by `pnpm test:db` against a local PostGIS. The database is optional: it stores ingested live news, ingestion runs and payment state, while curated history and DEMO scenarios ship with the code and are served from memory.

## Time

Times are epoch milliseconds (UTC) in code and `timestamptz` in Postgres. Every temporal record carries precision metadata:

```ts
Temporal = { start: ISO, end?: ISO, precision: 'century'|'decade'|'year'|'month'|'day'|'hour'|'minute', approximate: boolean, label?: string }
```

| Concept in the brief      | Representation                  |
| ------------------------- | ------------------------------- |
| year / month / day / hour | `precision`                     |
| unknown-day               | `precision: 'month'`            |
| approximate               | `approximate: true` (“c. 1880”) |
| range                     | `end` present                   |

`precisionLabel()` maps these to the database `date_precision`/label vocabulary. The UI never shows more precision than stored (`formatTemporal`), and the timeline never lists a record in a period finer than its precision unless the record certainly covers it (`inPeriod`): “1815” is not an event of 18 June 1815, and a range dated to the month is on the days between its first and last month only. A date to the day counts for every hour of that day. The timeline's density bars count a record where the periods of the track's unit begin to list it (`listedSpan`), so no bar marks a day that lists nothing: October 1965 – March 1966 is counted on 1 November on a day track. The navigator floor is `TEMPORAL_CONFIG.minNavigableYear` (1800); years are astronomical, so earlier eras need no schema change (Postgres stores BC dates; `toPgTimestamp` converts).

## Events (the fundamental object)

An **event** is the globe marker. News events aggregate many articles; historical events are curated.

`events`: id, kind (`news|historical`), is_demo, title, summary, why_it_matters, category, tags, time_start/time_end/date_precision/date_approximate, importance (1–5, LOD), confidence (clustering × location), conflict_id, counts, wikipedia_title, location (name, precision, confidence, country_code, `geography(Point)`), participants (jsonb), image (jsonb), provenance (jsonb), generated `period tstzrange`. GiST on `geom` and `period`.

Related tables: `event_locations`, `event_geometries`, `event_relations`, `articles`, `event_articles`, `media_assets`, `citations`.

Ingestion writes `news_sources`, `events` and `articles` as upserts by id (`on conflict (id) do update`) and `event_articles` with `on conflict do nothing`, so re-ingesting a story updates its rows. The four statements run in one transaction, each passing its rows as one JSON parameter expanded with `jsonb_to_recordset`. Rows are first shaped to the table constraints, so one odd article cannot roll back the whole batch: `image_url` is kept only if it is `https://`, snippets are capped at 600 characters, a source country only as a two-letter code, articles without an `https://` URL are skipped together with their links, and lone UTF-16 surrogates (invalid in `jsonb`) are replaced by U+FFFD. Each row list is deduplicated and sorted by key, so concurrent ingestions lock rows in the same order and cannot deadlock each other.

### Knowledge graph (`event_relations`)

`from_id TYPE to_id` with `confidence`, `source`, `notes`. Types: `PRECEDED_BY, LED_TO, PART_OF, RELATED_TO, RESPONSE_TO, ESCALATION_OF, TERRITORIAL_CHANGE, PEACE_AGREEMENT`. Only `LED_TO` asserts causation and is used sparingly; the UI and AI say “relevant context, not proven causation”.

`GET /api/events/:id/context` returns the links on both sides of an event, newest first, each with its `direction`: `out` when the event is the link's `from`, `in` when it is its `to`. The card's "Then ↔ Now" rows and the assistant's `get_historical_context` label each link from the event's side (`relationLabel` in `packages/shared/src/relation-labels.ts`): `A PRECEDED_BY B` is “Earlier context” on A's card and “Later development” on B's; `PART_OF` is “Part of” / “Includes”, `LED_TO` “Led to” / “Led to this”, `RESPONSE_TO` “Response to” / “Drew a response”, `ESCALATION_OF` “Escalation of” / “Escalated into”, `PEACE_AGREEMENT` “Peace agreement for” / “Peace agreement”; `RELATED_TO` and `TERRITORIAL_CHANGE` read the same both ways. A link's notes show on both cards, so they name the event they describe.

## Sources and perspectives

`news_sources`: publisher, domain, country, `source_type` (wire agency, public broadcaster, state media, commercial, nonprofit, reader-funded, …), ownership, national perspective. A publisher's identity is its `id`: `domain` has a plain index (`news_sources_domain_idx`) but is not unique, so a curated registry entry and an earlier automatic source (`src-auto-…`) may share a domain.

`source_profiles` stores publisher orientation (`LEFT` through `RIGHT`, `MIXED`, `UNRATED`), method, source, source URL, confidence, review date and illustrative flag. A database constraint and Zod require provenance for ratings. The API checks the latest real profile when reading an event, including cached publishers and publishers beyond the article preview. For remaining outlets, [the documented directory fallbacks](CONTENT_LICENSING.md#political-orientation-ratings) apply. Unknown publishers stay `UNRATED` and fictional demo ratings are illustrative.

`articles` store headline, canonical https URL, publication time, language, source country, an optional ≤600-char snippet and image URL — never full text.

News list and search results include `politicalRelevance`, a boolean derived from the full event. Only eligible stories include `publisherSpectrum`, a sparse count by rating with each publisher ID counted once. For archived news, `Article.origin` is `wikipedia-citation` only when a citation supplies a usable title. Generic link labels are excluded from framing analysis.

`POST /api/news/spectrum` returns `readings` keyed by event ID for politically relevant news. It skips unrelated stories before calling a model. Each `NewsReading` carries a five-point position, low or medium confidence, method (`ai` or `local`), reason, quote, text source and sample count. It can also identify the article, model or fallback reason. Estimates never update `source_profiles`.

## Historical geography

`historical_entities` (kingdom, empire, republic, colony, protectorate, occupation zone, disputed region, control zone, …) and `historical_geometries`: MultiPolygon, `valid_from`/`valid_to`, `date_precision` (incl. `snapshot`), `geometry_precision` (`world-scale|regional|survey-grade`), `certainty` (`CERTAIN|APPROXIMATE|DISPUTED|RECONSTRUCTED`), status, disputed, source, license, citation; generated `validity` range with GiST.

`geometries_at(at, tolerance, bbox)` returns only geometry **valid at that instant** — no extrapolation.

The historical globe uses the dated [OpenHistoricalMap index](apps/web/public/data/ohm/polities.json). LIVE uses Natural Earth at regional and global scales. Below 900 km it requests the visible [Terrae land boundaries](CONTENT_LICENSING.md#detailed-present-day-land-borders), retaining the regional lines until all tiles have arrived. The [LIVE fill renderer](apps/web/src/globe/liveFills.ts) uses the same line tiles for both adjoining country polygons. It clips colour to the land mask and uses the historical palette at 26% opacity. The 1:110 million label polygons have no fill. Near an undisputed land line, the direction of its nearest segment refines the OHM country pick within 3 km. The API fallback and the assistant select the nearest approximate historical-basemaps snapshot within five years, or Natural Earth from 2011 onward. They report missing coverage when neither is available. See the [border audit](BORDER_AUDIT.md) for coverage and precision.

## Conflicts, frontlines, control zones

`conflicts`; `frontlines` (MultiLineString, validity, certainty, side A/B, disputed, confidence, source, license); `control_zones` (MultiPolygon, controlled_by, validity, certainty). `frontlines_at(at, conflict)` again returns only valid records. Bundled records: the 38th-parallel division line (defined by latitude; endpoints approximate) and five present-day ceasefire / control lines from Natural Earth's "Line of control" class — Korea's Military Demarcation Line (from 27 July 1953), Kashmir's Line of Control (from 2 July 1972), the 1974 Israel–Syria line, the 1974 Cyprus ceasefire line and the Western Sahara berm — all APPROXIMATE (world-scale geometry). Real frontlines of ongoing wars are **not** bundled — import them from a licensed, cited dataset.

**Reconstructed fronts** (`packages/shared/src/fronts.ts`, data in `packages/shared/src/data/fronts/`, built by `pnpm data:fronts` from `scripts/fronts/*.ts`). No open dataset records the fronts of past wars day by day; what is recorded is when places changed hands. A _theatre_ (Eastern Front 1941–45, Korean War, …) lists places with the periods one side held them. For any moment each place gets a level (positive while that side holds it, growing with the time since or until it changed hands, capped at the theatre's horizon); the levels are interpolated over a Delaunay triangulation of the places and the zero contour is the front — so the line moves toward a town in the weeks before it falls, crosses it on the day, and rings a besieged one. The initial line omits long triangles and triangles that would be displaced by neutral positions. Inland fronts are clipped to land. Certainty is `RECONSTRUCTED`: the map follows the recorded dates at each listed place and interpolates between places. The same triangulation gives the ground each side holds (`controlAreas`), which the web app's Territories layer paints. It is computed in the browser for the timeline's hour (no requests); the assistant reads it through `get_frontline_at_date` and `compare_frontlines`, as places, never as an exact line. Adding a war is adding a place list: `Name | Wikipedia title | periods`, coordinates from Wikidata (cached in `scripts/fronts/coords.json`).

A campaign can keep disjoint sectors in separate triangulations, with an optional horizon per sector. The builder checks that each ordinary position belongs to one sector. A temporary group contributes positions only during its lead position's intervals of control by side A. An isolated post uses a local radius in kilometres instead of affecting the surrounding triangulation. Coastal spans can exceed the inland edge limit only in campaigns with a separate sea limit and seven intervening water samples. [The map checks](BORDER_AUDIT.md#occupations-and-close-zoom) distinguish contacts between opponents from the outer edges of the estimate.

**Battle sites on the globe.** The [battle audit](scripts/audit-battle-fronts.ts) writes a compact index of theatre memberships and named transfers in `battle-theatres.json`. The server and browser both apply the local date windows first. When Frontlines is on, the globe compares the site with that hour’s line in its own active theatre, allowing 30 km for interpolation and including documented surrender days. Other battle sites can be enabled separately, including battles with no mapped campaign. This does not change the event list, coordinates, search results or the original dates on cards. Rebuild both indexes with `pnpm data:audit-battles --write` after changing places, events or dates.

The first and last theatre days are inclusive. A holding interval `[from, to)` changes colour at midnight UTC on each endpoint. A town that changes hands still shows its battle through that day. The line follows the same triangle edges as the fill, including small pockets. Each country's mask preserves its own holes, and overlapping countries form a union so the occupation colour survives overlaps.

**Battle markers** (`packages/shared/src/battle-timing.ts`). With Frontlines or Territories enabled, markers follow the selected day even on a month or year timeline. Day precision follows `listedSpan` unless a local interval or a documented action is available. With incomplete dates, only those confirmed days are shown on the moving map. The broader event dates remain on the card and in the calendar. The API resolves duplicate IDs to a single entry and indexes the alternate names for search. The [frontline audit](FRONTLINE_AUDIT.md) describes how the build matches named actions to changes of control and how to regenerate local dates.

**Occupations** in [the occupation file](packages/shared/src/data/fronts/occupations.ts) specify country names, dates, colours and geographic limits. The map clips each occupation to the corresponding dated country. `controlAt` returns these areas before the moving campaigns. In Norway a background covers the mainland from capitulation, then recedes to the south and west as the campaign records local withdrawals through Finnmark. The assistant receives the active records as `occupations_in_force`.

Each control triangle that contains both sides supplies the exact intersection for the two fills and the red line. The [map](apps/web/src/globe/visibleFronts.ts) follows the shared edges through the full mesh, even if a section has no surviving line in the standalone position estimate. It cuts the result at dated neutral borders and overlying campaigns. A neutral-border triangle with an artificial inland vertex may exceed the campaign distance limit by up to 80 km only when the real places are within the original limit. The map follows an uninterrupted contour through channels up to 35 km long, retaining every bend and trimming the open ends to the shore. Separate pockets stay separate. Maritime perimeters are independent. `holderAt(theatre, day, lon, lat)` reports that campaign's estimated holder before country masks and other campaigns are applied.

Interpolating between far-apart towns runs ahead of the facts (two salients joined across country nobody took), so where a front's course is known it is written down as a **line** (`@line label = lat,lon; … | periods on its left | periods on its right | spacing | offset` in a theatre's place list, or a surveyed file in `scripts/fronts/data/`): unnamed places are set either side of it, which pins the front to it for as long as it stood there. The Eastern Front carries the limits of the German advance (the Leningrad siege line and the Oranienbaum bridgehead, the Volkhov, the Tikhvin thrust, the approaches to Moscow, the Tula pocket, the Don, Stalingrad, the Terek and the Caucasus) and the stable fronts of 1942–45 this way; the Western Front the Rhine; the Finnish front its line of 1941–44; the Western Desert the Alamein line. `pnpm data:audit-fronts [id]` looks for what is left: ground a side is given far from any place it holds and nearer to one the other side holds, and places whose holder the rest of the list would get wrong.

The **Territories layer** in [territory.ts](apps/web/src/globe/territory.ts) stitches the boundary ways into closed rings. Painting, labels and picking use the same rules for closing rings and crossing the date line. A country's complete ring is kept even if only the landward part of one of its ways is drawn as a border. The [colour build](scripts/build-ohm-colors.ts) compares every pair of contemporaries that share a non-maritime way and adjusts similar automatic colours once per country across the timeline. Occupation regimes and dependencies can share the colour of their governing power.

The [inland scan](scripts/lib/ohm-holes.ts) identifies closed gaps over time. Reviewed supplements in `polities.json` use the same delta-encoded ways as the base records. The index loader splits the affected intervals and combines the perimeters, cancelling shared edges. These dated changes apply to colours, outlines and picking.

Where coverage is missing, the build may carry the shape of a previous or subsequent holder in `OhmIndex.carried`. It paints underneath the dated countries and has no independent border or label. Near coasts the fill can extend up to 0.2° to include nearby islands. A land mask clips the result. Regional tiles use higher-resolution ways and simplified OpenStreetMap coastlines in 5.625° cells. At tile level 8 and closer, [detailed land](apps/web/src/globe/detailLand.ts) uses full OpenStreetMap shoreline rings in 0.703125° cells packed into groups of 64. The [frontline clipping code](apps/web/src/globe/frontShore.ts) intersects the same coastline and lake rings at close zoom. The coast is modern across all dates. The base map of countries is cached while the war zones change. Occupation fills respect the same drawing order as the underlying countries, so neutral enclaves retain their colour. Remaining historical land without a mapped holder uses a neutral grey-beige background. That background supplies no ownership, selectable polygon or military control.

## AI outputs

`ai_outputs`: cache key, purpose, model, input/output/cache-read tokens, cost, output, expiry. (The Worker currently caches per isolate and records usage in memory — see `/api/ai/usage`; the table is ready for persistence.)

## Payments

`payment_actions` (id `wl_…`, option, event, amount, currency, state, environment, PayPal order id (unique), capture id, PayPal status, last error) — the **server-side truth**. States: `REVIEW → CREATED → APPROVED → CAPTURED|PENDING|DECLINED|FAILED|CANCELLED → REFUNDED`, enforced by `canTransition()` so late/duplicate events cannot downgrade a capture. After creation only the PayPal-derived fields change (`paypal_order_id`, `state`, `capture_id`, `paypal_status`, `last_error`, `updated_at`); amount, currency, environment and ids are immutable for the API (`PaymentStore.update` accepts nothing else, and the column grants below enforce it).

State changes are compare-and-set: `PaymentStore.update(id, patch, { expectState })` runs `update … where id = $1 and state = <expected> returning …` and returns nothing if the stored state has changed since it was read. A decision made on a stale read (e.g. a `CHECKOUT.ORDER.APPROVED` webhook racing the capture) therefore cannot overwrite a newer state written concurrently; the service re-reads and decides again (up to 3 attempts).

`payment_transactions` is the audit log. `paypal_webhook_events` (primary key = PayPal event id, plus `processed_at` and `claimed_at`) gives webhook idempotency. `claimWebhook` inserts the receipt or takes over an unprocessed one, setting `claimed_at` (a 2-minute processing lease) in the same statement (`… on conflict (event_id) do update set claimed_at = now() where processed_at is null and (claimed_at is null or claimed_at < now() - 2 minutes) returning event_id`), and answers `claimed`, `in-progress` or `done`. Only one delivery of an event is processed at a time: a concurrent copy gets HTTP 409, so PayPal retries it later. `completeWebhook` sets `processed_at` when processing has finished; a later copy is acknowledged as `duplicate`. If processing throws, `releaseWebhook` clears the lease so PayPal's retry is handled again (an abandoned lease expires after 2 minutes). Transient failures while adopting an unknown order (network, database) surface as HTTP 5xx so PayPal retries; orders that are not ours or unknown to PayPal (`FOREIGN_ORDER`, `UNKNOWN_ORDER`) are `ignored`. If a payment keeps changing underneath three compare-and-set attempts, the request fails with 503 `PAYMENT_BUSY` (and a webhook stays unprocessed) rather than silently skipping the transition.

## Operations

`provider_health`, `ingestion_runs` (one row per ingestion: provider, start/finish, stage counts, errors), `schema_migrations` (created by the migration runner).

## Migrations

| File                                                                | Contents                                                                                                                        |
| ------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| `db/migrations/20261014000001_core_schema.sql`                      | `create extension if not exists postgis`, tables, CHECK constraints, GiST indexes                                               |
| `db/migrations/20261014000002_functions.sql`                        | query functions `events_in_window`, `event_by_id`, `geometries_at`, `frontlines_at`, `prune_live_news`                          |
| `db/migrations/20261014000003_webhook_processing_source_domain.sql` | `paypal_webhook_events.processed_at` (existing receipts marked processed); `news_sources.domain` no longer unique (plain index) |
| `db/migrations/20261014000004_webhook_claim_lease.sql`              | `paypal_webhook_events.claimed_at` (processing lease)                                                                           |
| `db/grants.sql`                                                     | least-privilege grants for `worldlens_app` (see below)                                                                          |
| `db/tests/smoke.sql`                                                | SQL smoke checks, run by `pnpm test:db`                                                                                         |

`pnpm db:migrate` (`scripts/db-migrate.ts`) records applied files in `schema_migrations`, applies each new migration in its own transaction, then re-applies `db/grants.sql` on every run (so the role can be created after the first migration). It reads only `MIGRATION_DATABASE_URL`, from the environment first, then from `apps/api/.dev.vars` (surrounding quotes tolerated). There is deliberately no fallback to `DATABASE_URL`: that belongs to the restricted API role, and a generic `DATABASE_URL` in the shell could point at an unrelated database. Use the owner role (e.g. `neondb_owner`) over Neon's direct connection string (host without `-pooler`): the first migration enables PostGIS, which needs the owner. Put it in the git-ignored `apps/api/.dev.vars` (`.dev.vars*` is ignored, except `.dev.vars.example`) rather than typing it inline, where it would end up in shell history:

```sh
# apps/api/.dev.vars
MIGRATION_DATABASE_URL=postgresql://neondb_owner:<password>@<endpoint-id>.<region>.aws.neon.tech/neondb?sslmode=require
```

The runner never prints the connection string: it warns on a `-pooler` host, prints only host and database name, reports an invalid URL with a fixed message, and prints errors with connection strings redacted.

`pnpm test:db` (`scripts/test-migrations.sh`) finds the PostgreSQL server binaries in `/usr/lib/postgresql/*/bin` (Debian/Ubuntu, newest wins), else via `pg_ctl` on `PATH` (e.g. Homebrew on macOS), or takes `PGBIN=/path/to/bin`; it uses `$PGBIN/psql` and fails with a clear message if none is found. (macOS + Homebrew has not been tested: there is no Mac in the build environment.) It creates a throwaway UTF-8 cluster from that PostgreSQL + PostGIS (PostgreSQL 16 + PostGIS 3 in the build environment) set up like Neon: a non-superuser `neondb_owner` owns the database and runs the migrations, PostGIS belongs to the superuser, and the role `worldlens_app` is created. It runs the real runner twice (the first run must print no warnings, the second must apply no migration), runs `db/tests/smoke.sql`, then runs the 15 repository integration tests (`apps/api/src/data/postgres.integration.test.ts`) connected as `worldlens_app`. Besides reads, upserts and payment records, they cover constraint-shaped rows, concurrent ingestions without deadlock, a curated and an automatic source sharing a domain, webhook leases (one claimant among simultaneous deliveries, release and expiry) and compare-and-set updates. `pnpm test` runs the unit tests and skips these 15.

## Access control

Browsers never connect to the database; only the API Worker does, with `DATABASE_URL` (Neon pooled connection string, host `*.neon.tech`) as the role `worldlens_app`. There is no RLS: Supabase's `anon`/`authenticated`/`service_role` roles do not exist on Neon, so the policies were replaced by explicit GRANTs in `db/grants.sql`. It first revokes everything (tables, sequences, functions) from `worldlens_app`, so every run converges to exactly this list, which covers what `apps/api/src/data/postgres.ts` does. There is no `delete` anywhere:

| Objects                                                                            | `worldlens_app`                                                                                                                          |
| ---------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| content tables (sources, events, articles, geography, conflicts, media, citations) | select                                                                                                                                   |
| `news_sources`, `events`, `articles`                                               | insert, update (live-news upserts)                                                                                                       |
| `event_articles`                                                                   | insert                                                                                                                                   |
| `ingestion_runs`                                                                   | select, insert; usage on `ingestion_runs_id_seq`                                                                                         |
| `payment_actions`                                                                  | select, insert; update only on `paypal_order_id`, `state`, `capture_id`, `paypal_status`, `last_error`, `updated_at`                     |
| `payment_transactions`                                                             | select, insert; usage on `payment_transactions_id_seq`                                                                                   |
| `paypal_webhook_events`                                                            | insert; select (`event_id`, `processed_at`, `claimed_at`) and update (`processed_at`, `claimed_at`) only — raw payloads are not readable |
| functions `events_in_window`, `event_by_id`                                        | execute                                                                                                                                  |
| `ai_outputs`, `provider_health`, `prune_live_news`                                 | nothing (`prune_live_news` is not called by any code)                                                                                    |

Create the role with SQL while connected as the owner, not in the Neon console: roles created through the Neon Console, CLI or API inherit `neon_superuser` (e.g. `CREATEROLE`, `pg_write_all_data`), whereas SQL-created roles get only what is granted. Preferably in `psql`:

```sql
create role worldlens_app with login;
\password worldlens_app
```

`\password` prompts for the password and sends only a SCRAM hash, not the plaintext. (`create role worldlens_app with login password '<password>';` in the Neon SQL Editor also works, but leaves the plaintext in the editor history and logs.) Until the role exists, `db/grants.sql` skips with a notice. The smoke test asserts that `worldlens_app` cannot delete payments, rewrite webhook receipts, delete payment transactions, change a payment's amount or environment, read raw webhook payloads, delete events, run `prune_live_news`, or create or drop tables.
