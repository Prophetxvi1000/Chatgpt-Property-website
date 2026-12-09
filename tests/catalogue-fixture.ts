import { createCatalogueClient } from "../lib/catalogue-api";

export const getCataloguePage = () => createCatalogueClient(process.env.SUPABASE_URL, process.env.SUPABASE_PUBLISHABLE_KEY);

export function getListings() {
  return getCataloguePage()({ limit: 100 });
}

export function demoId(row: number) {
  return `a0000000-0000-4000-8000-${String(row).padStart(12, "0")}`;
}
