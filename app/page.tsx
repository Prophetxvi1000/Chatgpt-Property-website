import { Explorer } from "@/components/explorer";
import { getListings } from "@/lib/listings";

export default async function Home() {
  return <Explorer listings={await getListings()} />;
}
