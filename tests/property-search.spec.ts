import { expect, test, type Page } from "@playwright/test";
import type { Listing } from "../lib/listings";
import { demoId, getListings } from "./catalogue-fixture";
import { insidePolygon, validPolygon, type MapView } from "../lib/geography";
import type { Coordinates } from "../lib/listings";
import { defaultFilters, searchListings } from "../lib/property-search";

async function openFilters(page: Page) {
  await page.getByRole("button", { name: /^Filters(?: \d+)?$/ }).click();
  const panel = page.getByRole("dialog", { name: "Property filters" });
  await expect(panel).toBeVisible();
  return panel;
}

async function expectResults(page: Page, expected: Listing[], ordered = false) {
  const ids = expected.map(({ id }) => id);
  const cards = page.getByTestId("listing-card");
  await expect.poll(() => cards.evaluateAll((items, sort) => {
    const found = items.map((item) => item.id);
    return sort ? found.sort() : found;
  }, !ordered)).toEqual(ordered ? ids : [...ids].sort());

  await expectMapResults(page, ids);
}

async function expectMapResults(page: Page, ids: string[]) {
  await expect.poll(() => page.locator("[data-marker-count]").evaluateAll((markers, expected) => {
    const expectedIds = new Set(expected);
    return {
      total: markers.reduce((sum, marker) => sum + Number(marker.getAttribute("data-marker-count")), 0),
      unexpected: markers.map((marker) => marker.getAttribute("data-property-marker"))
        .filter((id) => id !== "group" && !expectedIds.has(id ?? "")),
    };
  }, ids)).toEqual({ total: ids.length, unexpected: [] });
}

type Case = [label: string, value: string, expected: (listing: Listing) => boolean, control?: "select"];
const advancedCases: Case[] = [
  ["Minimum asking price (€)", "600000", (entry) => entry.price >= 600000],
  ["Maximum asking price (€)", "330000", (entry) => entry.price <= 330000],
  ["Minimum internal area (m²)", "180", (entry) => entry.areaM2 >= 180],
  ["Maximum internal area (m²)", "110", (entry) => entry.areaM2 <= 110],
  ["Minimum external area (m²)", "40", (entry) => entry.externalAreaM2! >= 40],
  ["Maximum external area (m²)", "0", (entry) => entry.externalAreaM2 === 0],
  ["Minimum price per m² (€)", "3950", (entry) => Math.round(entry.price / entry.areaM2) >= 3950],
  ["Maximum price per m² (€)", "3600", (entry) => Math.round(entry.price / entry.areaM2) <= 3600],
  ["Bedrooms", "3", (entry) => entry.bedrooms === 3, "select"],
  ["Bathrooms", "1", (entry) => entry.bathrooms === 1, "select"],
  ...(["Finished", "Furnished", "Shell form", "On plan"] as const).map((value): Case => ["Property condition", value, (entry) => entry.condition === value, "select"]),
  ["Floor level", "0", (entry) => entry.floorLevel === 0, "select"],
  ["Floor level", "-1", (entry) => entry.floorLevel === -1, "select"],
  ["Garage availability", "yes", (entry) => entry.hasGarage === true, "select"],
  ["Garage availability", "no", (entry) => entry.hasGarage === false, "select"],
  ["Lift availability", "yes", (entry) => entry.hasLift === true, "select"],
  ["Lift availability", "no", (entry) => entry.hasLift === false, "select"],
  ["Tenure", "Freehold", (entry) => entry.tenure === "Freehold", "select"],
  ["Tenure", "Ground rent", (entry) => entry.tenure === "Ground rent", "select"],
  ["Listed from", "2026-11-25", (entry) => entry.listedOn! >= "2026-11-25"],
  ["Listed to", "2026-11-20", (entry) => entry.listedOn! <= "2026-11-20"],
  ["Estate agency", "Demo Agency – Coast", (entry) => entry.agency === "Demo Agency – Coast", "select"],
];

for (const [index, section] of [advancedCases.slice(0, 8), advancedCases.slice(8, 19), advancedCases.slice(19)].entries()) {
  test(`advanced filters update cards and map live (group ${index + 1})`, async ({ page }) => {
    const listings = await getListings();
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/");
    const panel = await openFilters(page);
    for (const [label, value, matches, control] of section) {
      await test.step(`${label} = ${value}`, async () => {
        await panel.getByRole("button", { name: "Reset filters" }).click();
        if (control === "select") await panel.getByRole("combobox", { name: label, exact: true }).selectOption(value);
        else await panel.getByLabel(label, { exact: true }).fill(value);
        const expected = listings.filter(matches);
        expect(expected.length).toBeGreaterThan(0);
        expect(expected.length).toBeLessThan(listings.length);
        await expectResults(page, expected);
        await expect(panel.getByRole("button", { name: `Show ${expected.length} ${expected.length === 1 ? "property" : "properties"}` })).toBeVisible();
      });
    }
  });
}

test("multiple localities include and exclude, with type and price filters combined", async ({ page }) => {
  const listings = await getListings();
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/");
  const panel = await openFilters(page);
  for (const locality of ["Sliema", "Valletta", "Victoria", "Għarb"]) {
    await panel.getByRole("combobox", { name: "Include localities", exact: true }).selectOption(locality);
  }
  await expectResults(page, listings.filter((item) => ["Sliema", "Valletta", "Victoria", "Għarb"].includes(item.locality)));
  for (const locality of ["Sliema", "Valletta"]) await panel.getByRole("combobox", { name: "Exclude localities", exact: true }).selectOption(locality);
  await expectResults(page, listings.filter((item) => ["Victoria", "Għarb"].includes(item.locality)));
  await panel.getByLabel("Minimum asking price (€)").fill("400000");
  await panel.getByLabel("Maximum asking price (€)").fill("600000");
  await panel.getByLabel("Minimum internal area (m²)").fill("200");
  await panel.getByRole("button", { name: "Close filters" }).click();
  await page.getByLabel("Property type", { exact: true }).selectOption("Farmhouse");
  await page.getByLabel("Island", { exact: true }).selectOption("Gozo");
  await expectResults(page, listings.filter(({ id }) => id === demoId(4)));
  await page.getByRole("button", { name: "Clear filters", exact: true }).click();
  const exclusion = await openFilters(page);
  for (const locality of ["Sliema", "Valletta"]) await exclusion.getByRole("combobox", { name: "Exclude localities", exact: true }).selectOption(locality);
  await expectResults(page, listings.filter((item) => !["Sliema", "Valletta"].includes(item.locality)));
  await exclusion.getByRole("button", { name: "Remove Sliema from exclude localities" }).click();
  await expectResults(page, listings.filter((item) => item.locality !== "Valletta"));
});

test("sorting by price, internal area, unit price and listing date", async ({ page }) => {
  const listings = await getListings();
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/");
  await expectResults(page, listings);
  const sort = page.getByLabel("Sort properties");
  const unit = (entry: Listing) => Math.round(entry.price / entry.areaM2);
  const orders: [string, (a: Listing, b: Listing) => number][] = [
    ["low", (a, b) => a.price - b.price], ["high", (a, b) => b.price - a.price],
    ["area-low", (a, b) => a.areaM2 - b.areaM2], ["area-high", (a, b) => b.areaM2 - a.areaM2],
    ["unit-low", (a, b) => unit(a) - unit(b)], ["unit-high", (a, b) => unit(b) - unit(a)],
    ["newest", (a, b) => b.listedOn!.localeCompare(a.listedOn!)],
  ];
  for (const [key, order] of orders) {
    await sort.selectOption(key);
    await expectResults(page, [...listings].sort(order), true);
  }
});

test("visible map search follows the camera and can be turned off", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/");
  const toggle = page.getByRole("button", { name: "Search visible map" });
  const cards = page.getByTestId("listing-card");
  await toggle.click();
  await expect(cards).toHaveCount(50);
  await page.getByRole("button", { name: "Show Courtyard Farmhouse in Għarb on the map" }).click();
  await expect.poll(() => cards.count()).toBeLessThan(16);
  await expect(page.locator(`#${demoId(4)}`)).toBeVisible();
  const inView = await cards.evaluateAll((items) => items.map((item) => item.id).sort());
  expect(inView.length).toBeGreaterThan(0);
  await expectMapResults(page, inView);

  const panel = await openFilters(page);
  await panel.getByRole("button", { name: "Save search" }).click();
  await expect(panel.getByRole("status")).toHaveText("Search saved in this browser.");
  await page.reload();
  await expect(cards).toHaveCount(50);
  const restored = await openFilters(page);
  await restored.getByRole("button", { name: "Load saved search" }).click();
  await restored.getByRole("button", { name: "Close filters" }).click();
  await expect(toggle).toHaveAttribute("aria-pressed", "true");
  await expect.poll(() => cards.evaluateAll((items) => items.map((item) => item.id).sort())).toEqual(inView);

  await page.getByRole("button", { name: "Show Malta and Gozo", exact: true }).click();
  await expect(cards).toHaveCount(50);
  await toggle.click();
  await expect(toggle).toHaveAttribute("aria-pressed", "false");
});

test("draw, combine, save, restore and clear a custom search area", async ({ page }) => {
  const listings = await getListings();
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/");
  const map = page.getByRole("region", { name: "Interactive property map" });
  const canvas = map.locator("canvas");
  await map.getByRole("button", { name: "Draw area", exact: true }).click();
  const finish = map.getByRole("button", { name: "Search this area" });
  await expect(finish).toBeDisabled();
  for (const [x, y] of [[85, 67], [350, 67], [350, 202], [85, 202]]) {
    await canvas.click({ position: { x, y } });
  }
  await map.getByRole("button", { name: "Undo point" }).click();
  await expect(map.getByRole("status")).toHaveText("3 points");
  await canvas.click({ position: { x: 85, y: 202 } });
  await expect(finish).toBeEnabled();
  await finish.click();
  const gozo = listings.filter((item) => item.island === "Gozo");
  await expectResults(page, gozo);

  await page.getByLabel("Property type", { exact: true }).selectOption("Farmhouse");
  await page.getByLabel("Sort properties").selectOption("newest");
  const expected = gozo.filter((item) => item.type === "Farmhouse").sort((a, b) => b.listedOn!.localeCompare(a.listedOn!));
  await expectResults(page, expected, true);
  const panel = await openFilters(page);
  await panel.getByLabel("Maximum asking price (€)").fill("600000");
  const budgeted = expected.filter((item) => item.price <= 600000);
  await expectResults(page, budgeted, true);
  await panel.getByRole("button", { name: "Save search" }).click();
  await panel.getByRole("button", { name: "Reset filters" }).click();
  await expectResults(page, listings);
  await page.reload();

  const reopened = await openFilters(page);
  await reopened.getByRole("button", { name: "Load saved search" }).click();
  await expect(reopened.getByLabel("Maximum asking price (€)")).toHaveValue("600000");
  await expectResults(page, budgeted, true);
  await reopened.getByRole("button", { name: "Close filters" }).click();
  await expect(page.getByLabel("Sort properties")).toHaveValue("newest");
  await map.getByRole("button", { name: "Redraw area" }).click();
  await map.getByRole("button", { name: "Cancel", exact: true }).click();
  await expectResults(page, budgeted, true);
  await map.getByRole("button", { name: "Clear area" }).click();
  await expect(page.getByTestId("listing-card")).toHaveCount(listings.filter((item) => item.type === "Farmhouse" && item.price <= 600000).length);
});

test("polygon boundaries count, concave gaps are excluded and crossed edges are rejected", () => {
  const polygon: Coordinates[] = [[0, 0], [4, 0], [4, 4], [2, 2], [0, 4]];
  expect(validPolygon(polygon)).toBe(true);
  expect(insidePolygon([1, 1], polygon)).toBe(true);
  expect(insidePolygon([4, 2], polygon)).toBe(true);
  expect(insidePolygon([2, 3], polygon)).toBe(false);
  expect(validPolygon([[0, 0], [3, 3], [0, 3], [2, 0]])).toBe(false);
  expect(validPolygon([[0, 0], [1, 1], [2, 2]])).toBe(false);
});

test("the drawn area and visible extent intersect with listing attributes", async () => {
  const fixtures = await getListings();
  const view: MapView = { bounds: [14.2, 36, 14.29, 36.1], center: [14.25, 36.05], zoom: 12 };
  const polygon: Coordinates[] = [[14.24, 36.02], [14.32, 36.02], [14.32, 36.08], [14.24, 36.08]];
  const filters = { ...defaultFilters, withinView: true, polygon, minPrice: "300000" };
  const expected = fixtures.filter(({ coordinates: [x, y], price }) =>
    x >= 14.24 && x <= 14.29 && y >= 36.02 && y <= 36.08 && price >= 300000,
  );
  expect(expected.length).toBeGreaterThan(0);
  expect(searchListings(fixtures, filters, view)).toEqual(expected);
});

test("the filter drawer fits mobile and retains both ends of a range", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto("/");
  const panel = await openFilters(page);
  await panel.getByLabel("Minimum asking price (€)").fill("500000");
  await panel.getByLabel("Maximum asking price (€)").fill("550000");
  await expect(panel.getByRole("button", { name: /^Show [1-9]/ })).toBeVisible();
  await panel.getByRole("button", { name: /^Show \d+/ }).click();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(360);
  const cards = page.getByTestId("listing-card");
  await expect(cards.first()).toBeVisible();
  const askingPrices = await cards.locator(".card-price").allTextContents();
  expect(askingPrices.every((price) => {
    const value = Number(price.replace(/\D/g, ""));
    return value >= 500000 && value <= 550000;
  })).toBe(true);
  expect(errors).toEqual([]);
});
