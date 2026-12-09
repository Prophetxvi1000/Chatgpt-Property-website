import { Explorer } from "@/components/explorer";
import { CatalogueError } from "@/lib/catalogue-api";
import { getListings } from "@/lib/catalogue";
import { getFilterOptions } from "@/lib/property-search";

export const dynamic = "force-dynamic";

export default async function Home() {
  const listings = await getListings().catch((error: unknown) => {
    if (!(error instanceof CatalogueError)) throw error;
    console.error(error.message);
    return null;
  });

  if (listings === null) {
    return (
      <main className="mx-auto max-w-xl px-6 py-24">
        <h1 className="mb-3 text-3xl font-extrabold">Property catalogue unavailable</h1>
        <p>Check that Supabase is running, the catalogue migrations are applied, and the website is configured to connect.</p>
      </main>
    );
  }
  return <Explorer listings={listings} options={getFilterOptions(listings)} />;
}
