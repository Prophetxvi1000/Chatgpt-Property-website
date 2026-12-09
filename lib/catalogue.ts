import "server-only";
import { CatalogueError, createCatalogueClient } from "./catalogue-api";
import type { Listing } from "./listings";

export async function getListings(): Promise<Listing[]> {
  const getPage = createCatalogueClient(process.env.SUPABASE_URL, process.env.SUPABASE_PUBLISHABLE_KEY);
  const items: Listing[] = [];
  let after: string | undefined;
  const pageSize = 500;

  for (;;) {
    const page = await getPage({ after, limit: pageSize });
    items.push(...page);
    if (page.length < pageSize) return items;
    const next = page.at(-1)?.id;
    if (!next || next === after) throw new CatalogueError(200, "invalid_cursor");
    after = next;
  }
}
