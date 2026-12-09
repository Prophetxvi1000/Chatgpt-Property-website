import { expect, test } from "@playwright/test";
import { demoId, getListings } from "./catalogue-fixture";
import { buildListingIndex } from "../lib/map-listings";

test("zoomed-out clusters give way to individual priced markers and the card follows selection", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/");
  const map = page.getByRole("region", { name: "Interactive property map" });
  const cluster = map.locator('.cluster-marker[data-property-marker="group"]').first();
  await expect(cluster).toBeVisible();
  await expect(cluster).toHaveAccessibleName(/properties from €.*Zoom in/);
  const initialClusters = await map.locator(".cluster-marker").count();
  await cluster.click();
  await expect.poll(() => map.locator(".cluster-marker").count()).not.toBe(initialClusters);

  const exactCard = page.locator(`#${demoId(1)}`);
  await exactCard.locator(".card-photo").click();
  const exact = map.locator(`[data-property-marker="${demoId(1)}"]`);
  await expect(exact).toHaveAttribute("aria-pressed", "true");
  await expect(exact).toHaveAccessibleName(/€495,000.*Exact location/);
  await expect(exact).toHaveAttribute("data-precision", "exact");
  await expect(exact).toHaveCSS("position", "absolute");
  await exact.click();
  await expect(exactCard).toHaveClass(/card-selected/);

  const approximateCard = page.locator(`#${demoId(4)}`);
  await approximateCard.getByRole("button", { name: /on the map/ }).click();
  const approximate = map.locator(`[data-property-marker="${demoId(4)}"]`);
  await expect(approximate).toHaveAttribute("aria-pressed", "true");
  await expect(approximate).toHaveText("≈ €580k");
  await expect(approximate).toHaveAccessibleName(/€580,000.*Approximate area/);
  await approximate.click();
  await expect(approximateCard).toHaveClass(/card-selected/);
  await approximateCard.getByRole("button", { name: /View details/ }).click();
  await expect(page.getByRole("dialog")).toContainText("does not identify a property address");
});

test("listings that share an approximate map point can each be selected", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/");
  const map = page.getByRole("region", { name: "Interactive property map" });
  await page.locator(`#${demoId(7)}`).getByRole("button", { name: /on the map/ }).click();
  await expect(map.locator(`[data-property-marker="${demoId(7)}"]`)).toHaveAttribute("aria-pressed", "true");
  await map.getByRole("button", { name: /Choose a property/ }).click();
  await map.locator(".nearby-scroll").getByRole("button", { name: /Victoria/ }).click();
  await expect(page.locator(`#${demoId(32)}`)).toHaveClass(/card-selected/);
});

test("satellite and locality boundaries are available in full-screen mode", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/");
  const expand = page.getByRole("button", { name: "Full-screen map" });
  await expand.click();
  const full = page.getByRole("dialog", { name: "Interactive property map" });
  await expect(full).toBeVisible();
  expect(await full.boundingBox()).toMatchObject({ x: 0, y: 0, width: 1440, height: 900 });

  const imagery = page.waitForResponse((response) => response.url().endsWith("/maps/malta-sentinel-2.webp") && response.ok());
  await full.getByRole("button", { name: "Satellite", exact: true }).click();
  expect((await imagery).headers()["content-type"]).toBe("image/webp");
  await expect(full.getByRole("link", { name: "Copernicus Sentinel data" })).toBeVisible();

  const councils = page.waitForResponse((response) => response.url().endsWith("/maps/malta-local-councils.geojson") && response.ok());
  await full.getByRole("button", { name: "Locality boundaries", exact: true }).click();
  expect((await (await councils).json()).features).toHaveLength(68);
  await expect(full.getByRole("button", { name: "Locality boundaries", exact: true })).toHaveAttribute("aria-pressed", "true");

  await full.getByRole("button", { name: "Street", exact: true }).click();
  await expect(full.getByRole("link", { name: "Copernicus Sentinel data" })).toBeHidden();
  await page.keyboard.press("Escape");
  await expect(full).toBeHidden();
  await expect(expand).toBeFocused();
});

test.describe("touch map", () => {
  test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });

  test("opens full screen, switches layers and returns to a selected card", async ({ page }) => {
    await page.goto("/");
    const card = page.locator(`#${demoId(1)}`);
    await card.getByRole("button", { name: /on the map/ }).tap();
    const marker = page.locator(`[data-property-marker="${demoId(1)}"]`);
    await expect(marker).toHaveAttribute("aria-pressed", "true");
    await page.getByRole("button", { name: "Full-screen map" }).tap();
    const full = page.getByRole("dialog", { name: "Interactive property map" });
    expect(await full.boundingBox()).toMatchObject({ x: 0, y: 0, width: 390, height: 844 });
    await full.getByRole("button", { name: "Satellite", exact: true }).tap();
    await expect(full.getByRole("button", { name: "Satellite", exact: true })).toHaveAttribute("aria-pressed", "true");
    await marker.tap();
    await full.getByRole("button", { name: "View listing" }).tap();
    await expect(full).toBeHidden();
    await expect(card).toBeVisible();
    await expect(card).toHaveClass(/card-selected/);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390);
  });
});

test("spatial index groups fifty thousand listings and only returns nearby pins at street zoom", async () => {
  const [sample] = await getListings();
  const listings = Array.from({ length: 50_000 }, (_, i) => ({
    ...sample, id: `stress-${i}`, price: 250000 + i,
    coordinates: [14.2 + (i % 250) * 0.0014, 35.82 + Math.floor(i / 250) * 0.0012] as [number, number],
  }));
  const index = buildListingIndex(listings);
  const overview = index.getClusters([14.1, 35.75, 14.6, 36.12], 9);
  expect(overview.length).toBeLessThan(80);
  expect(overview.reduce((sum, feature) => sum + ("point_count" in feature.properties ? feature.properties.point_count : 1), 0)).toBe(50_000);
  const close = index.getClusters([14.38, 35.89, 14.4, 35.91], 16);
  expect(close.length).toBeGreaterThan(0);
  expect(close.length).toBeLessThan(300);
  expect(close.every(({ properties }) => "id" in properties)).toBe(true);
});
