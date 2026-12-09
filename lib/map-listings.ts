import Supercluster from "supercluster";
import type { Coordinates, Listing } from "./listings";

interface ListingPoint { id: string; price: number }
interface ClusterSummary { minPrice: number }

export function buildListingIndex(listings: Listing[]) {
  return new Supercluster<ListingPoint, ClusterSummary>({
    radius: 64,
    maxZoom: 14,
    map: ({ price }) => ({ minPrice: price }),
    reduce: (summary, child) => { summary.minPrice = Math.min(summary.minPrice, child.minPrice); },
  }).load(listings.map(({ coordinates, id, price }) => ({
    type: "Feature",
    geometry: { type: "Point", coordinates },
    properties: { id, price },
  })));
}

export type ListingIndex = ReturnType<typeof buildListingIndex>;

export type ListingPin =
  | { kind: "listing"; coordinates: Coordinates; listing: Listing }
  | { kind: "cluster"; coordinates: Coordinates; clusterId: number; count: number; price: number }
  | { kind: "nearby"; coordinates: Coordinates; listings: Listing[]; price: number; offsetY: number };
