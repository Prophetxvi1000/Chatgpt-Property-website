# Authorised agency import

The first adapter reads CSV files supplied by an agency or its authorised distributor. The CLI has three steps. **Check** normalises the file locally. **Stage** writes private candidates. **Publish** applies only rows verified against an original source. Neither the CLI nor the website fetches agency listing pages. The [source assessment](./source-feasibility.md) explains the proposed Alliance pilot.

## Set up an approved source

1. Obtain written permission for collection and public display, and record its reference. Ask separately for permission to display photo URLs. Keep the written agreement outside the repository.
2. Apply the latest Supabase migration. In your Supabase SQL Editor, register the agency and the source. Replace the sample values with the approved agency, origins, and reference. Enable the source only after the agreement is in place.

   ```sql
   with agency as (
     insert into public.agencies (name, website_url)
     values ('Approved agency name', 'https://agency.example')
     on conflict (website_url) do update set name = excluded.name
     returning id
   )
   insert into public.listing_import_sources (
     agency_id, slug, authorization_reference, listing_origins, image_origins, image_permission_basis, enabled
   )
   select id, 'approved-agency', 'Private agreement reference',
     array['https://agency.example'], array[]::text[], null, true
   from agency;
   ```

   The example allows listing URLs from one origin and leaves images disabled. If the agreement covers display by URL, set the exact approved photo origins and use the applicable permission basis `agency_permission`, `licensed`, or `owned`.

3. Copy `.env.import.example` to `.env.import.local` and fill in `SUPABASE_IMPORT_KEY` with a Supabase secret key or legacy service-role key. Keep it in the operator’s local environment. The website continues to use its publishable key. Set `SUPABASE_URL` in `.env.local` or the terminal environment. Store export and verification files outside Git.

## File format and review

Use CSV with UTF-8 headers. Each row represents an agency listing reference. These are the supported columns:

```csv
reference,source_url,transaction_type,title,description,locality,island,property_type,price_eur,bedrooms,bathrooms,internal_area_m2,external_area_m2,property_condition,floor_level,has_garage,has_lift,tenure,longitude,latitude,location_precision,first_listed_on,status,image_url,image_alt
```

- Supply the original reference and canonical HTTPS URL in every row. Use `sale` or `rent` for transaction type and `available`, `under_offer`, `sold`, `withdrawn`, or `unavailable` for status. Only sales can be published. Rent stays staged because the current catalogue has no rental payment period.
- Use numeric values without formatting, including whole EUR asking prices and whole square metres. Use decimal longitude and latitude, `exact` or `approximate` only when confirmed, and ISO dates such as `2026-12-09`. Garage and lift accept `yes`, `no`, `true`, or `false`.
- Use the existing catalogue labels for the island, property type and condition. Leave fields blank when unknown. Available listings require a source-verified location, title, locality, island, supported type, price, bedroom and bathroom counts, and internal area. Incomplete rows can be kept for review. A photo is optional and may be included only if the agreement covers its display.
- Imports are incremental. A listing missing from a later file is unchanged. For removal, verify the original status and apply an explicit availability update against the previously imported reference.

Run the local check and then stage the agency file:

```bash
npm ci
npm run import:listings -- check /path/to/agency-export.csv
npm run import:listings -- stage /path/to/agency-export.csv approved-agency
```

The check reports rows that lack the sale or map fields needed for publication. The stage command returns a batch UUID. One batch accepts up to 500 records to keep database work and review bounded. Split larger files into smaller batches.

Open the original listing or agency record for each candidate. Enter the independently checked values into a separate verification CSV with the same columns. Include only rows you verified. If values differ, obtain a corrected export and stage it as a new batch. Use the actual verification time with its timezone.

```bash
npm run import:listings -- publish /path/to/verified-originals.csv BATCH_UUID \
  --reviewer "Reviewer Name" --verified-at 2026-12-09T15:00:00+01:00
```

Supabase compares each submitted record with the staged record before updating the catalogue. It records the reviewer and verification time, uses the stable agency/reference pair, and preserves price history through the catalogue trigger. Repeating an applied review leaves the listings unchanged. A newer review cannot be overwritten by an older one. To withdraw listings imported under a revoked authorisation, set the source’s `enabled` flag to `false` in the SQL Editor.

## Add another agency or format

An agency using the same CSV columns only needs an approved source registration. For a different authorised export format, add an adapter under `integrations/adapters/` that maps its fields to these input columns and register it in `integrations/import-feed.mjs`. The shared normaliser, private staging, review and catalogue writes stay the same. Add a synthetic fixture for its field mappings before using an agency file.

Test locally with `npm run test:imports` and `supabase/tests/listing-import.sql` against a seeded development database. The SQL test uses synthetic records and rolls back.
