# Għar Malta

Għar Malta is an interactive property directory prototype for Malta and Gozo. The catalogue contains 50 fictional homes across 25 localities. The nine reusable property photographs are AI-generated illustrations, and map pins represent approximate locations. Every card carries a **Fictional** label.

## Open the preview

1. Open the **website preview** link in the Codex response for this project.
2. On desktop, select a price marker to highlight and scroll to its listing. A marker with a + count opens a closer map view. Select a property's title to locate it on the map.
3. On a phone, use **Listings** and **Map** to switch views. Tap a listing title to open its map location. Tap an individual marker to return to the matching listing.
4. Use the filters for locality, island, property type and maximum price. The list and map share the same results. The heart button saves a property in this browser.

The preview is private to the Cloud environment owner and depends on the environment running. The app listens on port 3000. To restart the preview in Cloud, open a terminal in the project folder and run:

```bash
npm ci
npm run build
NODE_USE_ENV_PROXY=1 npm run start -- --hostname 0.0.0.0 --port 3000
```

## Run on your computer

1. Install [Node.js LTS](https://nodejs.org/) version 22 or newer and [Git](https://git-scm.com/).
2. Once the project is on GitHub, choose **Code → Download ZIP** and extract it, or clone the repository. In Cloud, the project is already available in `/workspace/ghar-malta`. Open a terminal in the folder containing `package.json`.
3. Install the dependencies and start the website:

   ```bash
   npm ci
   npm run dev
   ```

4. Open [http://localhost:3000](http://localhost:3000) in your browser. To stop the server, press **Ctrl+C**.

The demo requires no account, credentials, API keys, or subscription. The map uses OpenFreeMap’s Liberty vector basemap with OpenStreetMap data and visible attribution. A connection from the Next.js server to the tile host is required for the basemap. Review [OpenFreeMap’s service documentation](https://openfreemap.org/) before production deployment.

## Project structure

| Path | Purpose |
| --- | --- |
| `app/` | Next.js App Router page, same-origin map tiles, metadata and Tailwind CSS styling |
| `components/explorer.tsx` | Responsive listing explorer, filters, saved properties and details |
| `components/property-map.tsx` | MapLibre GL JS map, clickable prices and marker grouping |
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

The migration defines agencies, listings, publication status, an agency-scoped external ID for repeatable imports, and indexes for searching and map bounds. Row-level security lets public clients read available listings and their agencies. Future scheduled import jobs can upsert approved agency feeds by `(agency_id, external_id)`, store the source URL and update `last_seen_at`. Only mark unseen rows withdrawn after successfully fetching and processing a complete feed. Live agency data, scheduled imports and database connectivity are future stages. The migration is included for that work and is not required for the preview.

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
