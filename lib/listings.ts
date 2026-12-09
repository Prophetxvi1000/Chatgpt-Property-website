export const propertyTypes = ["Apartment", "Townhouse", "Villa", "Farmhouse", "Penthouse", "Maisonette"] as const;
export type PropertyType = typeof propertyTypes[number];
export const propertyConditions = ["Finished", "Furnished", "Shell form", "On plan"] as const;
export type PropertyCondition = typeof propertyConditions[number];
export const tenures = ["Freehold", "Ground rent"] as const;
export type Tenure = typeof tenures[number];
export type Coordinates = [longitude: number, latitude: number];
export type Island = "Malta" | "Gozo";

export interface Listing {
  id: string;
  propertyId: string;
  agencyId: string;
  reference: string;
  sourceUrl: string;
  description: string;
  lastVerifiedAt: string | null;
  status: "available";
  title: string;
  island: Island;
  locality: string;
  type: PropertyType;
  price: number;
  pricePerM2: number;
  bedrooms: number;
  bathrooms: number;
  areaM2: number;
  externalAreaM2: number | null;
  condition: PropertyCondition | null;
  floorLevel: number | null;
  hasGarage: boolean | null;
  hasLift: boolean | null;
  tenure: Tenure | null;
  listedOn: string | null;
  agency: string | null;
  coordinates: Coordinates;
  locationPrecision: "exact" | "approximate";
  photoUrl: string | null;
  photoAlt: string | null;
  fictional: boolean;
}

export function pricePerM2(listing: Listing) {
  return listing.pricePerM2;
}

export function formatFloor(level: number) {
  if (level === 0) return "Ground floor";
  if (level < 0) return `Basement ${Math.abs(level)}`;
  return `Floor ${level}`;
}

const euros = new Intl.NumberFormat("en-MT", { maximumFractionDigits: 0 });
export function formatPrice(price: number) {
  return `€${euros.format(price)}`;
}

export function locationLabel(listing: Listing) {
  return listing.locationPrecision === "exact" ? "Exact location" : "Approximate area";
}

export function markerPrice(price: number) {
  return price >= 1_000_000 ? `€${+(price / 1_000_000).toFixed(2)}M` : `€${+(price / 1000).toFixed(1)}k`;
}
