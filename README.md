# WorldLens

**A temporal world-intelligence globe.** What happened, where, when, what led to it, how it is being reported — and what you can do next.

WorldLens puts a realistic 3D Earth (CesiumJS) at the centre and lets you move through time from **1800 to LIVE**. Current events are clusters of articles (not one marker per article), historical events link to Wikipedia, borders are dated geometry with explicit certainty, and an AI assistant can _operate the globe_ through a strictly validated tool layer. Humanitarian events can expose a **Take Action** flow powered by the **PayPal JavaScript SDK v6 (sandbox)** with mandatory human review and server-verified confirmation.

> Built for the PayPal AI Hackathon 2026. Everything payment-related runs in the **PayPal SANDBOX — no real money moves**.

## What you can do

- Rotate/zoom a 3D Earth — with a mouse, a laptop touchpad (MacBook or Windows: two fingers move it, a pinch zooms, Shift + swipe tilts and turns; Layers › Scrolling chooses Auto, Move or Zoom) or a touch screen; a compass (top right) shows north and 2D/3D, faces north on a click, then switches 2D and 3D, and turns and tilts when dragged (keys N, U, O, R as in Google Earth); click events or clusters (a cluster of events at one place — or one clicked from as close as a cluster click flies — opens a list beside it to choose from); use the text **Events** list (keyboard/screen-reader route).
- Drag the **temporal navigator** from 1800 to now (century → hour, limited to the precision the data supports). _Before 1800 — Coming Soon._
- **LIVE** mode with a real UTC clock; **HISTORICAL MODE** shows the selected timestamp; **Return to Live** everywhere.
- Open an event for a summary, participants, historical context, source coverage and framing. **Political spectrum** appears for politics, public policy and related subjects such as diplomacy, protests and armed conflict. For example, a vote on disaster relief qualifies even when the original earthquake report does not. Select a nonzero spectrum count to see the publishers, matching headlines, available excerpts and original article links. Each outlet counts once. Perspectives gives the evidence behind each rating.
- Hover over a country button in **Participants** to preview its outline. Select it to fly to the country and keep the outline visible, then select it again to clear the mark.
- For eligible live and archived news, missing, mixed or conflicting publisher ratings trigger a separate estimate of the story’s wording. Open the story to see the quoted text, reasoning and confidence behind **AI framing** or **Local framing**. A Center estimate can mean the wording gives no clear direction.
- In **Ask AI**, select **Create brief** on an event or ask for a PDF or Word report about news or history. Try “Make a PDF timeline of WWII” or “Turn that into a Word document”. The browser builds files from the answer and its source links when you click Download. Both Chat and Agent support this. Without a model, WorldLens can still prepare briefs from matching records.
- Place names on the globe — cities, rivers, lakes, seas, mountains and deserts (Natural Earth) — sharp at the screen's full resolution whatever the graphics quality (like all text on the globe: event titles, counts and country names too, on 1× Windows screens as on a Mac), and placed so they never cover an event, a battle, a country name or each other (while the view moves, a name in the way steps aside); a layer in the settings. The assistant can mark a place: trace a river, outline a sea, lake, desert or range, ring a peak (several at once, each cleared with ×) — and a city, town or village anywhere in the world: outlined along its boundary while the view is close enough to see it, a pin from further out (zooming turns one into the other), and a pin alone where OpenStreetMap has no verified boundary for it. Boundaries, and cities beyond the globe's own names, come from OpenStreetMap's Nominatim and are **off until you set `CITY_BOUNDARIES_ENABLED=true`**: its public server has a [usage policy](https://operations.osmfoundation.org/policies/nominatim/) that makes this the decision of whoever runs the app (PROVIDERS.md).
- Click a numbered cluster to list its events (news, history and battles), with Zoom in.
- Search places, events, people, conflicts and dates: “Berlin 1945”, “Waterloo”, “Indonesia 1965”, “South China Sea”, “Ukraine”, “Napoleonic Wars”.
- Pick a past date and that day's **Borders** appear by themselves (OpenHistoricalMap: they change on the exact day a state, colony or occupation regime begins or ends); at LIVE, turn them on for Natural Earth boundaries and [Terrae land lines](CONTENT_LICENSING.md#detailed-present-day-land-borders) at close zoom. Switched off, they stay off. Never silently extrapolated.
- Ask the AI: “What is happening near Taiwan?”, “Show me Germany's territorial changes between 1933 and 1945”, “Why does this matter historically?”, “I have $20. How can I help?”.
- Take Action on humanitarian (demo) events → review → **you** approve in PayPal → receipt based on PayPal's capture response.

## Quick start

Requirements: Node 22+, pnpm 10.

```bash
pnpm install
pnpm dev:node        # API on :8787 (Node) + web on :5173  — no keys needed
# or: pnpm dev       # API via `wrangler dev` (workerd) + web
```

Open http://127.0.0.1:5173. With no keys you get: bundled Natural Earth II imagery, curated history, clearly labelled **DEMO** current events, the rule-based offline assistant, and a Take Action screen that explains PayPal is not configured.

Add keys (see [MANUAL_SETUP.md](MANUAL_SETUP.md)):

| Feature                      | Where                 | Variables                                                                                                                                                 |
| ---------------------------- | --------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Satellite imagery + terrain  | `apps/web/.env.local` | `VITE_MAPTILER_API_KEY`                                                                                                                                   |
| PayPal sandbox payments      | `apps/api/.dev.vars`  | `PAYPAL_CLIENT_ID`, `PAYPAL_CLIENT_SECRET`, `PAYPAL_WEBHOOK_ID`                                                                                           |
| AI assistant and framing     | `apps/api/.dev.vars`  | `GEMINI_API_KEY` (free, recommended), or `ANTHROPIC_API_KEY`, or any OpenAI-compatible gateway with `AI_PROVIDER=openai` (see MANUAL_SETUP.md)            |
| Persistence (Neon + PostGIS) | `apps/api/.dev.vars`  | `DATABASE_URL` (a `*.neon.tech` URL; `pnpm dev:node` also takes any PostgreSQL + PostGIS URL); schema via `pnpm db:migrate` with `MIGRATION_DATABASE_URL` |

News comes from **GDELT** (no key: its 15-minute knowledge-graph files by default, or the DOC 2.0 API with `GDELT_SOURCE=api`) and, with `RSS_ENABLED=true`, a fixed list of 12 publisher feeds (no key). Both are merged and clustered in one run.

Optional offline border data for development: `pnpm data:fetch-basemaps` then set `HISTORICAL_BASEMAPS_BASE_URL=http://127.0.0.1:5173/vendor/historical-basemaps/`.

## Scripts

| Command                           | What it does                                                                                                                                                                                                                                                                                                                      |
| --------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `pnpm test`                       | Vitest unit/integration tests (shared, api, web)                                                                                                                                                                                                                                                                                  |
| `pnpm test:e2e`                   | Playwright end-to-end (starts its own API with PayPal **test doubles** + web; never reuses a running API, so stop `pnpm dev` / `pnpm dev:node` to free port 8787 first)                                                                                                                                                           |
| `pnpm db:migrate`                 | Applies `db/migrations` and `db/grants.sql` to the database in `MIGRATION_DATABASE_URL` only (owner role, direct connection; best kept in `apps/api/.dev.vars`) — never `DATABASE_URL`                                                                                                                                            |
| `pnpm db:merge-duplicates`        | One-off: merges copies of a news story stored under several ids before stories kept their ids across runs, an earthquake's under other headlines too (marks them merged, nothing is deleted; a kept copy placed only by its country moves to the place in it its copies name most); same `MIGRATION_DATABASE_URL` as `db:migrate` |
| `pnpm test:db`                    | Applies migrations (twice; the second run must apply nothing) to a throwaway local PostGIS, runs smoke SQL, then the repository integration tests as the restricted `worldlens_app` role (Debian/Ubuntu, or `pg_ctl` on `PATH` / `PGBIN`; see MANUAL_SETUP.md)                                                                    |
| `pnpm typecheck`                  | Strict TypeScript in every package                                                                                                                                                                                                                                                                                                |
| `pnpm lint` / `pnpm format:check` | ESLint / Prettier                                                                                                                                                                                                                                                                                                                 |
| `pnpm data:build`                 | Rebuilds the Natural Earth gazetteer and outlines                                                                                                                                                                                                                                                                                 |

## Repository layout

```
apps/web        React + Vite + CesiumJS + Tailwind + Zustand + TanStack Query
apps/api        Cloudflare Worker (Hono + Zod); Node server for dev/e2e
packages/shared Temporal model, Zod schemas, AI tool registry, curated data, gazetteer
db/             PostgreSQL + PostGIS (Neon) migrations, grants and smoke tests
e2e/            Playwright specs (app flows, responsive, performance)
scripts/        Geodata build, basemap fetch, migration runner and test
```

## Documentation

[ARCHITECTURE](ARCHITECTURE.md) · [DATA_MODEL](DATA_MODEL.md) · [PERFORMANCE](PERFORMANCE.md) · [PROVIDERS](PROVIDERS.md) · [MANUAL_SETUP](MANUAL_SETUP.md) · [DEPLOYMENT](DEPLOYMENT.md) · [CONTENT_LICENSING](CONTENT_LICENSING.md) · [HACKATHON](HACKATHON.md)

## Honesty rules the code enforces

- Demo current events are synthetic, titled `DEMO:`, use fictional outlets and `.invalid` URLs.
- Political ratings describe publishers only. Each requires a method, source, confidence and review date. Profiles, Wikidata, cited Wikipedia entries and [Crosswire](https://crosswire.online/methodology) can supply ratings. Many outlets remain `UNRATED`. See [Content and licensing](CONTENT_LICENSING.md#political-orientation-ratings) for the criteria.
- Configuring an AI provider enables automatic framing estimates for eligible stories as they come into view. These requests use the shared AI budget. Without a provider or a usable response, WorldLens applies a low-confidence local check for explicit advocacy in English.
- Borders and ceasefire lines come only from dated, cited geometry; otherwise the UI says data is unavailable. The [coverage report](FRONT_COVERAGE.md) lists campaigns from 1800 through December 2024, checks battle markers against the reconstructed fronts and records gaps. The lines between documented control positions are estimates. There are no live fronts of ongoing wars. Countries' colours are kept to the land with OpenStreetMap's coastline (© OpenStreetMap contributors, ODbL), and the holes in the dated-borders source are corrected by a listed set of patches (CONTENT_LICENSING.md → OpenHistoricalMap).
- The AI cannot pay. No tool creates, approves or captures payments; success is shown only from PayPal's server-side response.

## License

[MIT](LICENSE) for the code. Data and media have their own licences — see [CONTENT_LICENSING.md](CONTENT_LICENSING.md).
