# Għar Malta

Għar Malta is an interactive property directory prototype for Malta and Gozo. The catalogue contains 50 fictional homes across 25 localities. The nine reusable property photographs are AI-generated illustrations. The map demonstrates both exact fictional points and approximate locality markers. Every card carries a **Fictional** label.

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

The preview is private to the Cloud environment owner and depends on the environment running. The app listens on port 3000. To restart the preview in Cloud, open a terminal in the project folder and run:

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

## Run on your computer

1. Install [Node.js LTS](https://nodejs.org/) version 22 or newer and [Git](https://git-scm.com/).
2. Once the project is on GitHub, choose **Code → Download ZIP** and extract it, or clone the repository. In Cloud, the project is already available in `/workspace/ghar-malta`. Open a terminal in the folder containing `package.json`.
3. Install the dependencies and start the website:

   ```bash
   npm ci
   npm run dev
   ```

4. Open [http://localhost:3000](http://localhost:3000) in your browser. To stop the server, press **Ctrl+C**.

The demo requires no account, credentials, API keys, or subscription. The map uses OpenFreeMap’s Liberty vector basemap with OpenStreetMap data and visible attribution. A connection from the Next.js server to the tile host is required for the street basemap. Review [OpenFreeMap’s service documentation](https://openfreemap.org/) before production deployment.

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
| `lib/listings.ts` | Typed listing model, fictional data and server-side data access function |
| `public/images/` | Local WebP property illustrations |
| `scripts/copy-map-worker.mjs` | Copies the installed MapLibre worker for same-origin loading |
| `supabase/migrations/` | PostgreSQL/PostGIS schema for a future Supabase catalogue |
| `tests/` | Playwright browser checks and fixture checks |

## Test the app

Run the following commands in the project folder. Playwright starts its own development server on port 3100.

```bash
npm run lint
npm run typecheck
npm run build
npx playwright install chromium
npm test
```

In Cloud, run `NODE_USE_ENV_PROXY=1 npm test` so the test server uses the Cloud network proxy. To test an already running build, set `PLAYWRIGHT_BASE_URL` to its URL. To use an installed Chromium binary, set `PLAYWRIGHT_CHROMIUM_EXECUTABLE` to its full path.

## Connect a database later

The app currently reads its local fixtures through `getListings()` on the server. An adapter for Supabase can return the same `Listing` shape to the existing interface. Convert PostGIS points to GeoJSON or use `ST_X` and `ST_Y`, returning coordinates as `[longitude, latitude]`. Keep database credentials on the server.

The migrations define agencies, listings, search attributes, publication status, an agency-scoped external ID for repeatable imports, and indexes for searching and map bounds. The additional search attributes allow unknown values for existing or incomplete agency records. Row-level security lets public clients read available listings and their agencies. Future scheduled import jobs can upsert approved agency feeds by `(agency_id, external_id)`, store the source URL and update `last_seen_at`. Only mark unseen rows withdrawn after successfully fetching and processing a complete feed. Live agency data, scheduled imports and database connectivity are future stages. The preview runs on the fictional fixtures without a database.

## GitHub and Vercel

This project is committed locally on `main`. To connect it to GitHub:

1. Sign in to GitHub and choose **New repository**. Set it to **Private** and leave the README, licence and .gitignore options unchecked.
2. Copy the new repository’s HTTPS URL from its setup page.
3. Run these commands from the project folder with that URL:

```bash
git remote add origin https://github.com/YOUR-USERNAME/ghar-malta.git
git push -u origin main
```

For a future Vercel deployment, import the GitHub repository as a new project with the **Next.js** preset and Node.js 22.x or newer. Keep the project root and default build settings. The demo build requires no environment variables. Check the hosting and map provider terms for the intended use before deploying.
