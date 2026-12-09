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
  title: string;
  island: Island;
  locality: string;
  type: PropertyType;
  price: number;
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
  photoUrl: string;
  fictional: boolean;
}

type Locality = [name: string, island: Island, longitude: number, latitude: number];
const localities: Locality[] = [
  ["Sliema", "Malta", 14.5038, 35.9113], ["Valletta", "Malta", 14.5124, 35.8987],
  ["Mellieħa", "Malta", 14.3611, 35.9599], ["Għarb", "Gozo", 14.2089, 36.0608],
  ["St Julian’s", "Malta", 14.4907, 35.9212], ["Rabat", "Malta", 14.3982, 35.8829],
  ["Victoria", "Gozo", 14.2403, 36.0448], ["Marsaskala", "Malta", 14.5672, 35.8626],
  ["Birżebbuġa", "Malta", 14.5287, 35.8258], ["Mdina", "Malta", 14.4031, 35.8855],
  ["Xagħra", "Gozo", 14.2643, 36.0505], ["Żebbuġ", "Malta", 14.4412, 35.8721],
  ["Gżira", "Malta", 14.4934, 35.9052], ["Nadur", "Gozo", 14.2956, 36.0378],
  ["Siġġiewi", "Malta", 14.4389, 35.8556], ["St Paul’s Bay", "Malta", 14.4000, 35.9489],
  ["Għajnsielem", "Gozo", 14.2900, 36.0258], ["Birgu", "Malta", 14.5208, 35.8886],
  ["Mosta", "Malta", 14.4258, 35.9100], ["Qala", "Gozo", 14.3108, 36.0353],
  ["Naxxar", "Malta", 14.4447, 35.9138], ["Sannat", "Gozo", 14.2443, 36.0245],
  ["Marsaxlokk", "Malta", 14.5440, 35.8418], ["Kalkara", "Malta", 14.5286, 35.8903],
  ["San Lawrenz", "Gozo", 14.2034, 36.0540],
];

type Example = [title: string, type: PropertyType, price: number, beds: number, baths: number, area: number, photo: number];
const examples: Example[][] = [
  [["Seafront Apartment", "Apartment", 495000, 2, 2, 112, 1], ["Limestone Townhouse", "Townhouse", 685000, 3, 2, 188, 2]],
  [["Villa with Pool", "Villa", 895000, 4, 3, 265, 3], ["Courtyard Farmhouse", "Farmhouse", 580000, 3, 3, 218, 4]],
  [["Terrace Penthouse", "Penthouse", 550000, 2, 2, 137, 5], ["Renovated Maisonette", "Maisonette", 320000, 2, 1, 106, 6]],
  [["Traditional Townhouse", "Townhouse", 395000, 3, 2, 155, 7], ["Light-filled Apartment", "Apartment", 285000, 2, 1, 88, 8]],
  [["Garden Villa", "Villa", 780000, 4, 3, 240, 9]],
];

const demoAgencies = ["Demo Agency – Harbour", "Demo Agency – Limestone", "Demo Agency – Islands", "Demo Agency – Coast"];

export function pricePerM2(listing: Listing) {
  return Math.round(listing.price / listing.areaM2);
}

export function formatFloor(level: number) {
  if (level === 0) return "Ground floor";
  if (level < 0) return `Basement ${Math.abs(level)}`;
  return `Floor ${level}`;
}

const fictionalListings: Listing[] = Array.from({ length: 50 }, (_, index) => {
  const [locality, island, longitude, latitude] = localities[index % localities.length];
  const sample = examples.flat()[index % 9];
  const [title, type, basePrice, bedrooms, bathrooms, area, photo] = sample;
  const isSecondInLocality = index >= localities.length;
  const adjustment = index < 9 ? 0 : (index % 11 - 5) * 6500;
  const locationPrecision = index % 4 === 0 ? "exact" : "approximate";
  return {
    id: `demo-${String(index + 1).padStart(3, "0")}`,
    title,
    locality,
    island,
    type,
    price: basePrice + adjustment,
    bedrooms,
    bathrooms,
    areaM2: area + (index < 9 ? 0 : index % 17 - 8),
    externalAreaM2: index % 8 === 0 ? 0 : (index * 7) % 80 + 4,
    condition: propertyConditions[index % propertyConditions.length],
    floorLevel: index % 12 === 11 ? -1 : index % 6,
    hasGarage: index % 3 === 0,
    hasLift: index % 5 > 1,
    tenure: index % 7 > 4 ? "Ground rent" : "Freehold",
    listedOn: new Date(Date.UTC(2026, 11, 9 - (index * 17) % 65)).toISOString().slice(0, 10),
    agency: demoAgencies[Math.floor(index / 3) % demoAgencies.length],
    locationPrecision,
    coordinates: locationPrecision === "approximate"
      ? [Number(longitude.toFixed(3)), Number(latitude.toFixed(3))]
      : [longitude + (isSecondInLocality ? -0.00055 : 0), latitude + (isSecondInLocality ? 0.0004 : 0)],
    photoUrl: `/images/home-${photo}.webp`,
    fictional: true,
  };
});

export async function getListings(): Promise<Listing[]> {
  return fictionalListings;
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
