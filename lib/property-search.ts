import { insideBounds, insidePolygon, validPolygon, type MapView } from "./geography";
import { pricePerM2, type Coordinates, type Listing } from "./listings";

export type FilterOptions = { localities: string[]; floors: number[]; beds: number[]; baths: number[]; agencies: string[] };

export function getFilterOptions(listings: Listing[]): FilterOptions {
  function unique<T extends string | number>(values: (T | null)[], compare: (a: T, b: T) => number) {
    return [...new Set(values.filter((value): value is T => value !== null))].sort(compare);
  }
  const alphabetical = (a: string, b: string) => a.localeCompare(b, "mt");
  const numeric = (a: number, b: number) => a - b;
  return {
    localities: unique(listings.map((item) => item.locality), alphabetical),
    floors: unique(listings.map((item) => item.floorLevel), numeric),
    beds: unique(listings.map((item) => item.bedrooms), numeric),
    baths: unique(listings.map((item) => item.bathrooms), numeric),
    agencies: unique(listings.map((item) => item.agency), alphabetical),
  };
}

export const sortOptions = [
  ["featured", "Featured"], ["low", "Price low to high"], ["high", "Price high to low"],
  ["area-low", "Internal area low to high"], ["area-high", "Internal area high to low"],
  ["unit-low", "Price per m² low to high"], ["unit-high", "Price per m² high to low"],
  ["newest", "Most recently listed"],
] as const;

export const defaultFilters = {
  query: "", island: "", type: "", minPrice: "", maxPrice: "", bedrooms: "", bathrooms: "",
  minInternal: "", maxInternal: "", minExternal: "", maxExternal: "", condition: "", floor: "",
  garage: "", lift: "", tenure: "", minUnitPrice: "", maxUnitPrice: "", listedFrom: "", listedTo: "",
  agency: "", includeLocalities: [] as string[], excludeLocalities: [] as string[],
  withinView: false, polygon: [] as Coordinates[], sort: "featured",
};

export type SearchFilters = typeof defaultFilters;
export type TextFilter = {
  [K in keyof SearchFilters]: SearchFilters[K] extends string ? K : never
}[keyof SearchFilters];

export function activeFilterCount(filters: SearchFilters) {
  return Object.entries(filters).filter(([key, value]) => key !== "sort" && (
    Array.isArray(value) ? value.length > 0 : Boolean(value)
  )).length;
}

function normalize(value: string) {
  return value.toLocaleLowerCase("en-MT").normalize("NFD").replace(/\p{Diacritic}/gu, "").replace(/ħ/g, "h").replace(/’/g, "'");
}

function inRange(value: number | null, min: string, max: string) {
  if (!min && !max) return true;
  return value !== null && (!min || value >= Number(min)) && (!max || value <= Number(max));
}

function matchesAvailability(value: boolean | null, filter: string) {
  return !filter || value === (filter === "yes");
}

export function searchListings(listings: Listing[], filters: SearchFilters, view: MapView | null) {
  const query = normalize(filters.query.trim());
  const { includeLocalities, excludeLocalities, polygon } = filters;
  const results = listings.filter((listing) =>
    (!filters.island || listing.island === filters.island) &&
    (!filters.type || listing.type === filters.type) &&
    (!query || normalize(`${listing.title} ${listing.locality} ${listing.island}`).includes(query)) &&
    (!includeLocalities.length || includeLocalities.includes(listing.locality)) &&
    !excludeLocalities.includes(listing.locality) &&
    inRange(listing.price, filters.minPrice, filters.maxPrice) &&
    inRange(listing.areaM2, filters.minInternal, filters.maxInternal) &&
    inRange(listing.externalAreaM2, filters.minExternal, filters.maxExternal) &&
    inRange(pricePerM2(listing), filters.minUnitPrice, filters.maxUnitPrice) &&
    (!filters.bedrooms || listing.bedrooms === Number(filters.bedrooms)) &&
    (!filters.bathrooms || listing.bathrooms === Number(filters.bathrooms)) &&
    (!filters.floor || listing.floorLevel === Number(filters.floor)) &&
    (!filters.condition || listing.condition === filters.condition) &&
    matchesAvailability(listing.hasGarage, filters.garage) &&
    matchesAvailability(listing.hasLift, filters.lift) &&
    (!filters.tenure || listing.tenure === filters.tenure) &&
    (!filters.agency || listing.agency === filters.agency) &&
    (!filters.listedFrom || (listing.listedOn !== null && listing.listedOn >= filters.listedFrom)) &&
    (!filters.listedTo || (listing.listedOn !== null && listing.listedOn <= filters.listedTo)) &&
    (!filters.withinView || view === null || insideBounds(listing.coordinates, view.bounds)) &&
    (!polygon.length || insidePolygon(listing.coordinates, polygon))
  );

  switch (filters.sort) {
    case "low": return results.sort((a, b) => a.price - b.price);
    case "high": return results.sort((a, b) => b.price - a.price);
    case "area-low": return results.sort((a, b) => a.areaM2 - b.areaM2);
    case "area-high": return results.sort((a, b) => b.areaM2 - a.areaM2);
    case "unit-low": return results.sort((a, b) => pricePerM2(a) - pricePerM2(b));
    case "unit-high": return results.sort((a, b) => pricePerM2(b) - pricePerM2(a));
    case "newest": return results.sort((a, b) => (b.listedOn ?? "").localeCompare(a.listedOn ?? ""));
    default: return results;
  }
}

export const searchStorageKey = "ghar-malta-search-v1";

function isCoordinates(value: unknown): value is Coordinates {
  return Array.isArray(value) && value.length === 2
    && typeof value[0] === "number" && Math.abs(value[0]) <= 180
    && typeof value[1] === "number" && Math.abs(value[1]) <= 90;
}

export function readSavedSearch(raw: string | null) {
  const stored = JSON.parse(raw ?? "null");
  if (!stored || typeof stored.filters !== "object" || stored.filters === null) return null;
  const { filters, camera } = stored;
  const result = { ...defaultFilters };
  for (const key of Object.keys(defaultFilters) as TextFilter[]) {
    if (typeof defaultFilters[key] === "string" && typeof filters[key] === "string") result[key] = filters[key];
  }
  for (const key of ["includeLocalities", "excludeLocalities"] as const) {
    if (Array.isArray(filters[key])) result[key] = filters[key].filter((value: unknown) => typeof value === "string");
  }
  if (Array.isArray(filters.polygon) && filters.polygon.every(isCoordinates) && validPolygon(filters.polygon)) {
    result.polygon = filters.polygon;
  }
  result.withinView = filters.withinView === true;
  if (!sortOptions.some(([value]) => value === result.sort)) result.sort = defaultFilters.sort;
  const restoredCamera = camera && isCoordinates(camera.center)
    && typeof camera.zoom === "number" && camera.zoom >= 8 && camera.zoom <= 18
    ? { center: camera.center as Coordinates, zoom: camera.zoom as number } : null;
  return { filters: result, camera: restoredCamera };
}
