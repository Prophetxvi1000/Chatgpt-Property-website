import type { Coordinates, Listing } from "./listings";

interface CatalogueRow {
  id: string;
  property_id: string;
  agency_id: string;
  reference: string;
  source_url: string;
  description: string;
  last_verified_at: string | null;
  status: Listing["status"];
  title: string;
  island: Listing["island"];
  locality: string;
  property_type: Listing["type"];
  price_eur: number;
  price_per_m2_eur: number;
  bedrooms: number;
  bathrooms: number;
  area_m2: number;
  external_area_m2: number | null;
  property_condition: Listing["condition"];
  floor_level: number | null;
  has_garage: boolean | null;
  has_lift: boolean | null;
  tenure: Listing["tenure"];
  listed_on: string | null;
  agency: string;
  longitude: number;
  latitude: number;
  location_precision: Listing["locationPrecision"];
  photo_url: string | null;
  photo_alt: string | null;
  is_fictional: boolean;
}

interface CatalogueQuery {
  after?: string;
  limit?: number;
  bbox?: [west: number, south: number, east: number, north: number];
  polygon?: { type: "Polygon"; coordinates: Coordinates[][] };
}

export class CatalogueError extends Error {
  constructor(public readonly status: number, public readonly code: string) {
    super(`Catalogue request failed (${status}, ${code}).`);
  }
}

function toListing(row: CatalogueRow): Listing {
  return {
    id: row.id,
    propertyId: row.property_id,
    agencyId: row.agency_id,
    reference: row.reference,
    sourceUrl: row.source_url,
    description: row.description,
    lastVerifiedAt: row.last_verified_at,
    status: row.status,
    title: row.title,
    locality: row.locality,
    island: row.island,
    type: row.property_type,
    price: row.price_eur,
    pricePerM2: row.price_per_m2_eur,
    bedrooms: row.bedrooms,
    bathrooms: row.bathrooms,
    areaM2: row.area_m2,
    externalAreaM2: row.external_area_m2,
    condition: row.property_condition,
    floorLevel: row.floor_level,
    hasGarage: row.has_garage,
    hasLift: row.has_lift,
    tenure: row.tenure,
    listedOn: row.listed_on,
    agency: row.agency,
    coordinates: [row.longitude, row.latitude],
    locationPrecision: row.location_precision,
    photoUrl: row.photo_url,
    photoAlt: row.photo_alt,
    fictional: row.is_fictional,
  };
}

function legacyAnonKey(key: string) {
  const segments = key.split(".");
  if (segments.length !== 3) return false;
  try {
    return JSON.parse(Buffer.from(segments[1], "base64url").toString("utf8")).role === "anon";
  } catch {
    return false;
  }
}

export function createCatalogueClient(projectUrl: string | undefined, publishableKey: string | undefined) {
  if (!projectUrl || !publishableKey) throw new CatalogueError(0, "missing_configuration");

  let endpoint: URL;
  try {
    const url = new URL(projectUrl);
    const loopback = ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname);
    if ((url.protocol !== "https:" && !(loopback && url.protocol === "http:")) ||
      url.username || url.password || url.search || url.hash || url.pathname !== "/") {
      throw new Error();
    }
    endpoint = new URL("/rest/v1/rpc/get_catalogue", url);
  } catch {
    throw new CatalogueError(0, "invalid_project_url");
  }

  const legacy = legacyAnonKey(publishableKey);
  if (!legacy && !/^sb_publishable_[A-Za-z0-9_-]+$/.test(publishableKey)) {
    throw new CatalogueError(0, "publishable_key_required");
  }

  return async function getCataloguePage(query: CatalogueQuery = {}) {
    let response: Response;
    try {
      response = await fetch(endpoint, {
        method: "POST",
        headers: {
          apikey: publishableKey,
          ...(legacy ? { Authorization: `Bearer ${publishableKey}` } : {}),
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          p_after_id: query.after,
          p_limit: query.limit,
          p_bbox: query.bbox,
          p_polygon: query.polygon,
        }),
        cache: "no-store",
        signal: AbortSignal.timeout(10000),
        redirect: "error",
      });
    } catch {
      throw new CatalogueError(0, "network_error");
    }

    const result = await response.json().catch(() => null);
    if (!response.ok) {
      const code = typeof result?.code === "string" && /^[A-Z0-9]{5,8}$/.test(result.code) ? result.code : "http_error";
      throw new CatalogueError(response.status, code);
    }
    if (!Array.isArray(result)) throw new CatalogueError(response.status, "invalid_response");
    return (result as CatalogueRow[]).map(toListing);
  };
}
