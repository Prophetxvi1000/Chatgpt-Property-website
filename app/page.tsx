import { Explorer } from "@/components/explorer";
import { getListings } from "@/lib/listings";
import { getFilterOptions } from "@/lib/property-search";

export default async function Home() {
  const listings = await getListings();
  return <Explorer listings={listings} options={getFilterOptions(listings)} />;
}
