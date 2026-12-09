# Għar Malta

Għar Malta is an interactive property directory prototype for Malta and Gozo. The sample Supabase catalogue contains 50 fictional homes across 25 localities. The nine reusable property photographs are AI-generated illustrations. The map demonstrates both exact fictional points and approximate locality markers. Sample cards carry a **Fictional** label.

## Open the preview

1. Open the **website preview** link in the Codex response for this project.
2. On desktop, select a price marker to highlight and scroll to its listing. A group shows its lowest asking price and the number of properties. Select a group to zoom in, or select a listing card to centre its location on the map.
3. On a phone, use **Listings** and **Map** to switch views. Tap a listing title to open its map location. Tap an individual marker to return to the matching listing.
4. Use the search bar for property names or localities, then narrow by island, property type or asking-price cap. Open **Filters** for the full set of criteria and **Sort properties** to change the result order. The list and map share the same results. The heart button saves a property in this browser.

## Use advanced search

- **Filters** includes asking-price, internal-area, external-area and price-per-square-metre ranges. It also includes exact bedroom and bathroom counts, floor level, property condition, garage, lift, tenure, listing dates and estate agency. Range endpoints and listing dates are inclusive. Price per square metre is the asking price divided by internal floor area, rounded to the nearest euro.
- Add as many localities as needed under **Include localities** and **Exclude localities**. With no included localities, every locality remains eligible. Exclusions take precedence if a locality is in both lists.
- Turn on **Search visible map** to restrict results to the current map extent. The results refresh when a pan or zoom finishes. On mobile, choose **Map** to reach these controls.
- Choose **Draw area**, click or tap at least three points around an area, then choose **Search this area**. Use **Undo point** to correct the shape. **Clear area** removes the boundary. If visible-map search is also on, results must satisfy both geographical limits.
- In **Filters**, choose **Save search** to store one set of preferences, including sorting and geographical settings, in your current browser. Use **Load saved search** after reopening the site. **Reset filters** clears the current search and restores the default sort. Your explicitly saved search is still available.
- The demo uses fictional listing dates and agency names. The details view shows each listing's searchable attributes.

The preview is private to the Cloud environment owner and depends on the environment running. The app listens on port 3000 and needs a running database and `.env.local`. To restart the preview in Cloud, open a terminal in the project folder and run:

```bash
npm ci
npm run build
NODE_USE_ENV_PROXY=1 npm run start -- --hostname 0.0.0.0 --port 3000
```

## Map layers and location accuracy

- Use the **Full-screen map** button to expand the map on desktop or mobile. Select a marker, then choose **View listing** to return to its highlighted card. Use **Exit full-screen map** or press Escape to return to the split view.
- **Street** uses OpenFreeMap and OpenStreetMap. **Satellite** shows a Sentinel-2 scene of Malta and Gozo captured on 24 August 2026. Image detail is limited by the source resolution, and coverage is limited to the islands and nearby water.
- **Locality boundaries** shows the OpenStreetMap administrative areas for Malta’s 68 local councils. These show locality coverage for orientation.
- Exact demo points use solid outlines. Approximate markers use a dashed outline and an **≈** prefix and show a general locality reference. For future agency imports, send coarse display coordinates for approximate listings and keep any private address or rooftop coordinates outside the public catalogue.
- Spatial indexing limits marker processing to the current viewport. Existing marker buttons are reused, clusters show their lowest asking price, crowded or coincident pins can be browsed as a group, and listings are paginated in sets of 60. The test suite checks the spatial index with 50,000 synthetic points. A larger live catalogue can serve viewport queries or vector tiles from PostGIS to keep the initial payload small.

### Map data and attribution

- **Street:** OpenFreeMap Liberty, OpenMapTiles and © OpenStreetMap contributors. [OpenFreeMap](https://openfreemap.org/) · [OpenStreetMap copyright](https://www.openstreetmap.org/copyright)
- **Local councils:** The downloadable [GeoJSON](./public/maps/malta-local-councils.geojson) contains the Malta extract’s administrative level 8 polygons, selected from the Geofabrik OSM extract and converted to WGS 84 GeoJSON. © OpenStreetMap contributors, available under ODbL 1.0. [Geofabrik Malta extract](https://download.geofabrik.de/europe/malta.html) · [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/)
- **Satellite:** Contains modified Copernicus Sentinel data 2026. The source scene is `S2B_33SVV_20260824_0_L2A` from Earth Search. Its true-colour composite was cropped to the Maltese islands, reprojected to Web Mercator and encoded as WebP. The image is served locally. [Source imagery](https://sentinel-cogs.s3.us-west-2.amazonaws.com/sentinel-s2-l2a-cogs/33/S/VV/2026/8/S2B_33SVV_20260824_0_L2A/TCI.tif) · [Copernicus Sentinel data legal notice](https://sentinels.copernicus.eu/documents/247904/690755/Sentinel_Data_Legal_Notice)

## Set up your own Supabase project

1. Sign up or sign in to [Supabase](https://supabase.com/dashboard). Choose **New project** in an organisation on the **Free** plan. Name it `ghar-malta`, choose a nearby region and save the generated database password in your password manager.
2. Install [Node.js LTS](https://nodejs.org/) version 22 or newer and [Git](https://git-scm.com/), then download or clone the GitHub project. Open a terminal in the folder containing `package.json` and run `npm ci`.
3. In the Supabase project, copy its **Project ref** under **Project Settings → General**. In the terminal, sign in, link the project and apply the database migrations plus the fictional sample data in order:

   ```bash
   npx supabase login
   npx supabase link --project-ref YOUR_PROJECT_REF
   npx supabase db push --include-seed
   ```

   Use the CLI or browser prompt for Supabase sign-in and the database password if requested. Run the push against the project you intend to use for the sample catalogue. To create the schema with an empty catalogue, run `npx supabase db push` without `--include-seed`.

4. In Supabase, open **Connect** for the project URL and **Project Settings → API Keys** for the **Publishable key**. In your code editor, copy `.env.example` to a new file named `.env.local` in the project folder. Paste your two values into that file:

   ```dotenv
   SUPABASE_URL=https://YOUR_PROJECT_REF.supabase.co
   SUPABASE_PUBLISHABLE_KEY=YOUR_PUBLISHABLE_KEY
   ```

   Keep this file local. Git ignores it. The Next.js server uses a publishable key with limited catalogue access. Keep the Supabase secret key, service-role key, database password and CLI access token out of app code, GitHub and chat.

5. Run `npm run dev` and open [http://localhost:3000](http://localhost:3000). A seeded project should show **50 properties**. Open a card’s details to check its listing reference and verification date. If the catalogue is unavailable, check the project URL, key, and whether `db push` succeeded. Restart the dev server after editing `.env.local`.

### Run a local Supabase project

Install and start Docker, then run `npx supabase start` from the project directory. It applies the migrations and seed to a local project. Use the local API URL and local publishable key shown by `npx supabase status` in `.env.local`. The app also supports a local legacy **anon** key. Start the website with `npm run dev`. Use `npx supabase stop` when you finish.

Street maps require a connection from Next.js to OpenFreeMap. The satellite image and locality boundaries are served from the project files. [OpenFreeMap service documentation](https://openfreemap.org/)

## Project structure

| Path | Purpose |
| --- | --- |
| `app/` | Next.js App Router page, same-origin map tiles, metadata and Tailwind CSS styling |
| `components/explorer.tsx` | Responsive listing explorer, filters, saved properties and details |
| `components/property-map.tsx` | MapLibre view, full-screen controls and visible-map search |
| `components/map-layers.tsx` | Satellite imagery and locality boundary layers |
| `components/map-listing-markers.ts`, `lib/map-listings.ts` | Spatial indexing, viewport marker reuse and clustering |
| `public/maps/` | OpenStreetMap council boundaries and Copernicus imagery |
| `components/map-search-area.ts` | Map input and GeoJSON overlays for drawn areas |
| `components/search-filters.tsx` | Advanced filters and local search preference controls |
| `lib/property-search.ts`, `lib/geography.ts` | Shared filtering, sorting and geometry |
| `lib/listings.ts` | Shared listing model and display formatting |
| `public/images/` | Local WebP property illustrations |
| `scripts/copy-map-worker.mjs` | Copies the installed MapLibre worker for same-origin loading |
| `lib/catalogue.ts`, `lib/catalogue-api.ts` | Server-side Supabase catalogue connection and typed response mapping |
| `supabase/migrations/` | PostgreSQL/PostGIS catalogue schema, permissions, indexes and queries |
| `supabase/seed.sql` | Fictional sample listings, agencies, photos and price observations |
| `supabase/tests/` | Rollback-only database validation and capacity checks |
| `tests/` | Playwright browser checks and fixture checks |

## Test the app

Connect a seeded test database using `.env.local`, then run the following commands in the project folder. Playwright starts its own development server on port 3100.

```bash
npm run lint
npm run typecheck
npm run build
npx playwright install chromium
npm test
```

In Cloud, run `NODE_USE_ENV_PROXY=1 npm test` so the test server uses the Cloud network proxy. To test an already running build, set `PLAYWRIGHT_BASE_URL` to its URL. To use an installed Chromium binary, set `PLAYWRIGHT_CHROMIUM_EXECUTABLE` to its full path.

## Database design

| Table | What it stores |
| --- | --- |
| `properties` | Canonical property UUID. Several confirmed agency listings can share it. |
| `agencies` | Agency UUID, name and website. |
| `listings` | Stable listing UUID, unique agency and source-reference pair, source URL, title, description, specs, internal and external areas, asking price, generated €/internal m², public PostGIS point and precision, first-listed and last-verified dates, and availability. |
| `listing_images` | Ordered photo references and permission basis. Only reviewed entries can be marked public. |
| `listing_price_history` | Initial and changed asking-price observations, written automatically. Repeated writes of the same price leave history unchanged. |
| `listing_duplicate_candidates` | Cross-agency review pairs with evidence and review status. A candidate does not merge property records. |

Public reads go through the `get_catalogue` RPC. It returns available listings and permitted cover photos. Row-level security and grants prevent anonymous or signed-in visitors from reading the underlying tables or writing catalogue data. Approximate coordinates are snapped to a coarse grid. Use an area reference point for approximate imports and keep private coordinates out of the catalogue.

The RPC supports UUID cursor pagination up to 500 rows per call. Pass `p_bbox` as `[west, south, east, north]`, `p_polygon` as a WGS 84 GeoJSON Polygon, or both for their intersection. Its PostGIS spatial index supports selective areas. Additional indexes support property-to-listing lookup, price, price per m², internal area, locality and specifications, first-listed dates, and price history. The privileged `find_listing_duplicate_candidates` RPC flags nearby exact points from different agencies with similar area, price and specifications. Review candidates before assigning a shared property UUID.

A future importer can resolve the property UUID, upsert using `(agency_id, external_id)`, and record successful checks in `last_verified_at`. Change availability status to retain a listing and its history when it goes off market. The website currently pages through available listings from Supabase and filters the loaded results in the browser. At live-catalogue scale, connect those filters and map views directly to bounded server queries.

Run these checks only against a local seeded development database. The second check inserts 100,000 temporary listings, verifies deep pagination and spatial-index use, then rolls back.

```bash
docker exec -i supabase_db_ghar-malta psql -U postgres -d postgres < supabase/tests/catalogue.sql
docker exec -i supabase_db_ghar-malta psql -U postgres -d postgres < supabase/tests/catalogue-scale.sql
```

## GitHub and Vercel

The source is on [GitHub](https://github.com/Prophetxvi1000/Chatgpt-Property-website) on the `main` branch. For Vercel, import the repository with the **Next.js** preset and use Node.js 22.x or newer. In the project’s **Environment Variables**, add `SUPABASE_URL` and `SUPABASE_PUBLISHABLE_KEY` for the deployment environments you intend to use. Check the hosting and map-provider terms for your intended use before deploying.

## Agency listing imports

See the [source-by-source feasibility assessment](docs/source-feasibility.md) and [authorised export setup and review guide](docs/agency-import.md). The catalogue currently displays the fictional database samples. Real agency records need an approved source registration and verification against the original listings before publication.
