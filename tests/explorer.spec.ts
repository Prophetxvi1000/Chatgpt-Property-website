import { expect, test } from "@playwright/test";
import { demoId, getListings } from "./catalogue-fixture";

test("the dataset covers Malta and Gozo with 50 unique fictional properties", async () => {
  const listings = await getListings();
  expect(listings).toHaveLength(50);
  expect(new Set(listings.map(({ id }) => id)).size).toBe(50);
  expect(new Set(listings.map(({ locality }) => locality)).size).toBe(25);
  expect(listings.filter(({ island }) => island === "Gozo")).toHaveLength(16);
  expect(listings.every(({ fictional, price, coordinates }) =>
    fictional && price > 0 && coordinates[0] > 14 && coordinates[1] > 35,
  )).toBe(true);
});

test("filters, sorting, details and saved properties work together", async ({ page }) => {
  await page.goto("/");
  const cards = page.getByTestId("listing-card");
  await expect(cards).toHaveCount(50);
  await expect(page.getByText("Fictional", { exact: true })).toHaveCount(50);
  await page.getByLabel("Island", { exact: true }).selectOption("Gozo");
  await expect(cards).toHaveCount(16);
  await page.getByLabel("Sort properties").selectOption("high");
  const prices = await cards.locator(".card-price").allTextContents();
  const values = prices.map((price) => Number(price.replace(/[^0-9]/g, "")));
  expect(values).toEqual([...values].sort((a, b) => b - a));

  await page.getByRole("searchbox").fill("Gharb");
  await expect(cards).toHaveCount(2);
  await page.getByLabel("Property type").selectOption("Farmhouse");
  await expect(cards).toHaveCount(1);
  await page.getByLabel("Maximum price", { exact: true }).selectOption("300000");
  await expect(page.getByText("No matching properties")).toBeVisible();
  await page.getByLabel("Maximum price", { exact: true }).selectOption("");
  await cards.getByRole("button", { name: /view details/i }).click();
  await expect(page.getByRole("dialog")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toBeHidden();

  await cards.getByRole("button", { name: /save /i }).click();
  await page.getByRole("button", { name: "Saved 1", exact: true }).click();
  await expect(cards).toHaveCount(1);
  await page.reload();
  await page.getByRole("button", { name: "Saved 1", exact: true }).click();
  await expect(cards).toHaveCount(1);
});

test("map and results select each other and use identical filters", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const tile = page.waitForResponse((response) =>
    response.url().includes("/api/basemap/planet/") && response.ok(),
  );
  await page.goto("/");
  expect((await tile).headers()["content-type"]).toBe("application/vnd.mapbox-vector-tile");
  const map = page.getByRole("region", { name: "Interactive property map" });
  await expect(map.locator("canvas")).toBeVisible();
  await expect(map.locator("[data-property-marker]").first()).toBeVisible();
  await map.locator('[data-property-marker="group"]').first().click();
  await page.getByRole("button", { name: "Show Malta and Gozo" }).click();
  await page.getByRole("searchbox").fill("Seafront Apartment Sliema");
  await page.getByLabel("Property type").selectOption("Apartment");
  const card = page.getByTestId("listing-card");
  await expect(card).toHaveCount(1);
  const marker = map.locator(`[data-property-marker="${demoId(1)}"]`);
  await marker.click();
  await expect(card).toHaveClass(/card-selected/);
  await expect(marker).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("searchbox").fill("");
  await page.getByLabel("Property type").selectOption("");
  const gozoCard = page.locator(`#${demoId(4)}`);
  await gozoCard.getByRole("button", { name: /show .* on the map/i }).click();
  await expect(map.locator(`[data-property-marker="${demoId(4)}"]`)).toHaveAttribute("aria-pressed", "true");
});

test("mobile map and list switch without horizontal overflow", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  const firstCard = page.getByTestId("listing-card").first();
  await expect(firstCard).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390);
  await firstCard.getByRole("button", { name: /show .* on the map/i }).click();
  await expect(page.getByRole("button", { name: "Map", exact: true })).toHaveAttribute("aria-pressed", "true");
  await expect(firstCard).toBeHidden();
  const marker = page.locator(`[data-property-marker="${demoId(1)}"]`);
  await expect(marker).toHaveAttribute("aria-pressed", "true");
  await marker.click();
  await expect(firstCard).toBeVisible();
  await expect(firstCard).toHaveClass(/card-selected/);
});
