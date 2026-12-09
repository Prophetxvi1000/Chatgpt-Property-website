import { expect, test } from "@playwright/test";
import { createCatalogueClient } from "../lib/catalogue-api";
import { demoId, getCataloguePage } from "./catalogue-fixture";

test("Supabase serves database IDs, details, images and unit prices through a cursor", async () => {
  const page = getCataloguePage();
  const first = await page({ limit: 3 });
  expect(first.map(({ id }) => id)).toEqual([demoId(1), demoId(2), demoId(3)]);
  const second = await page({ after: first[2].id, limit: 3 });
  expect(second.map(({ id }) => id)).toEqual([demoId(4), demoId(5), demoId(6)]);
  expect(first[0]).toMatchObject({
    reference: "demo-001",
    title: "Seafront Apartment",
    description: expect.stringContaining("Sliema"),
    pricePerM2: Math.round(495000 / 112),
    propertyId: expect.stringMatching(/^b[0-9a-f-]{35}$/),
    agencyId: expect.stringMatching(/^c[0-9a-f-]{35}$/),
    sourceUrl: "https://demo-agency-1.invalid/listings/demo-001",
    photoUrl: "/images/home-1.webp",
    status: "available",
    lastVerifiedAt: expect.stringMatching(/^2026-12-09/),
  });
});

test("PostGIS filters by viewport and polygon and rejects invalid search geometry", async () => {
  const page = getCataloguePage();
  const gozo = await page({ bbox: [14.15, 36, 14.35, 36.12] });
  expect(gozo).toHaveLength(16);
  expect(gozo.every(({ island }) => island === "Gozo")).toBe(true);
  const gharb = await page({
    bbox: [14.15, 36, 14.35, 36.12],
    polygon: { type: "Polygon", coordinates: [[[14.20, 36.055], [14.22, 36.055], [14.22, 36.065], [14.20, 36.065], [14.20, 36.055]]] },
  });
  expect(gharb.map(({ id }) => id)).toEqual([demoId(4), demoId(29)]);
  await expect(page({ bbox: [14.35, 36, 14.15, 36.12] })).rejects.toMatchObject({ status: 400, code: "22023" });
  await expect(page({ limit: 501 })).rejects.toMatchObject({ status: 400, code: "22023" });
});

test("the web adapter rejects privileged keys before making a request", () => {
  expect(() => createCatalogueClient("https://example.invalid", "sb_secret_example")).toThrow("publishable_key_required");
  const serviceRolePayload = Buffer.from(JSON.stringify({ role: "service_role" })).toString("base64url");
  expect(() => createCatalogueClient("https://example.invalid", `header.${serviceRolePayload}.signature`)).toThrow("publishable_key_required");
  expect(() => createCatalogueClient("http://example.invalid", "sb_publishable_example")).toThrow("invalid_project_url");
});

test("the browser receives database listings with no catalogue credential in the page", async ({ request }) => {
  const response = await request.get("/");
  expect(response.ok()).toBe(true);
  const html = await response.text();
  expect(html).toContain(demoId(1));
  expect(html).toContain("Seafront Apartment");
  const key = process.env.SUPABASE_PUBLISHABLE_KEY;
  if (!key || html.includes(key)) throw new Error("Catalogue credential isolation check failed");
});
