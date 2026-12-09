import { test } from "node:test";
import assert from "node:assert/strict";
import { prepareFeed } from "./import-feed.mjs";

const fields = "reference,source_url,transaction_type,title,description,locality,island,property_type,price_eur,bedrooms,bathrooms,internal_area_m2,external_area_m2,property_condition,floor_level,has_garage,has_lift,tenure,longitude,latitude,location_precision,first_listed_on,status,image_url,image_alt";
const row = 'SYN-001,https://agency.invalid/property/SYN-001,sale,Test Apartment,"First line, with a comma.\nSecond line.",Għarb,Gozo,apartment,450000,2,1,112,0,Finished,0,no,yes,Freehold,14.2089,36.0608,approximate,2026-12-01,available,https://images.invalid/photo.webp,Test photo';
const csv = (records) => Buffer.from(fields + "\n" + records + "\n");

test("a synthetic export preserves exact values and separates unknown from zero and false", () => {
  const file = csv(row);
  const a = prepareFeed("agency-csv", file);
  const item = a.rows[0];
  assert.equal(item.locality, "Għarb");
  assert.equal(item.property_type, "Apartment");
  assert.equal(item.description, "First line, with a comma.\nSecond line.");
  assert.equal(item.price_eur, 450000);
  assert.equal(item.area_m2, 112);
  assert.equal(item.external_area_m2, 0);
  assert.equal(item.floor_level, 0);
  assert.equal(item.has_garage, false);
  assert.equal(item.has_lift, true);
  assert.equal(item.image_url, "https://images.invalid/photo.webp");
  assert.deepEqual(a.held, []);
  assert.equal(a.sha256, prepareFeed("agency-csv", file).sha256);
});

test("incomplete and rental records stay unavailable to publication without fabricated values", () => {
  const incomplete = prepareFeed("agency-csv", csv(row.replace(",112,0,", ",,0,").replace(",36.0608,", ",,")));
  assert.equal(incomplete.rows[0].area_m2, null);
  assert.equal(incomplete.rows[0].latitude, null);
  assert.deepEqual(incomplete.held[0].missing, ["area_m2", "latitude"]);

  const letting = prepareFeed("agency-csv", csv(row.replace(",sale,", ",rent,")));
  assert.equal(letting.rows[0].transaction_type, "rent");
  assert.deepEqual(letting.held[0].missing, ["sale transaction"]);
});

test("bad values and duplicate references fail with a record number", () => {
  assert.throws(() => prepareFeed("agency-csv", csv(row.replace(",450000,", ",-450000,"))), /Record 1: price_eur/);
  assert.throws(() => prepareFeed("agency-csv", csv(row.replace(",2026-12-01,", ",2026-02-31,"))), /valid YYYY-MM-DD/);
  assert.throws(() => prepareFeed("agency-csv", csv(row.replace("https://agency.invalid", "https://user:pass@agency.invalid"))), /HTTPS URL/);
  assert.throws(() => prepareFeed("agency-csv", csv(row + "\n" + row)), /Record 2: duplicate listing reference/);
});
