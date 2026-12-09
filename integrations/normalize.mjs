const propertyTypes = ["Apartment", "Townhouse", "Villa", "Farmhouse", "Penthouse", "Maisonette"];
const propertyConditions = ["Finished", "Furnished", "Shell form", "On plan"];
const statuses = ["available", "under_offer", "sold", "withdrawn", "unavailable"];

export function normalizeListing(row) {
  function text(field, max) {
    const value = row[field]?.trim() || null;
    if (value && value.length > max) throw new Error(`${field} exceeds ${max} characters`);
    return value;
  }

  function choice(field, values) {
    const value = text(field, 80);
    if (!value) return null;
    const match = values.find((option) => option.toLowerCase() === value.toLowerCase());
    if (!match) throw new Error(`${field} contains an unsupported value`);
    return match;
  }

  function integer(field, min = 0, max = 2147483647) {
    const value = text(field, 20);
    if (!value) return null;
    const parsed = Number(value);
    if (!/^-?\d+$/.test(value) || !Number.isInteger(parsed) || parsed < min || parsed > max) {
      throw new Error(`${field} must be a whole number between ${min} and ${max}`);
    }
    return parsed;
  }

  function decimal(field, min, max) {
    const value = text(field, 32);
    if (!value) return null;
    const parsed = Number(value);
    if (!/^-?\d+(?:\.\d+)?$/.test(value) || !Number.isFinite(parsed) || parsed < min || parsed > max) {
      throw new Error(`${field} is outside the Malta and Gozo coordinate bounds`);
    }
    return parsed;
  }

  function bool(field) {
    const value = choice(field, ["yes", "no", "true", "false"]);
    return value === null ? null : value === "yes" || value === "true";
  }

  function url(field) {
    const value = text(field, 2048);
    if (!value) return null;
    try {
      if (!value.startsWith("https://") || /\s/.test(value)) throw new Error();
      const parsed = new URL(value);
      if (parsed.protocol !== "https:" || parsed.username || parsed.password || parsed.hash) throw new Error();
      if (parsed.href.length > 2048) throw new Error();
      return parsed.href;
    } catch {
      throw new Error(`${field} must be an HTTPS URL without credentials or a fragment`);
    }
  }

  const externalId = text("reference", 150);
  const sourceUrl = url("source_url");
  if (!externalId || !sourceUrl) throw new Error("reference and source_url are required to identify the original listing");

  const firstListedOn = text("first_listed_on", 10);
  if (firstListedOn) {
    const parsed = new Date(`${firstListedOn}T00:00:00Z`);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(firstListedOn) || !Number.isFinite(+parsed) ||
      parsed.toISOString().slice(0, 10) !== firstListedOn) throw new Error("first_listed_on must be a valid YYYY-MM-DD date");
  }

  return {
    external_id: externalId,
    source_url: sourceUrl,
    transaction_type: choice("transaction_type", ["sale", "rent"]),
    title: text("title", 220),
    description: text("description", 12000),
    locality: text("locality", 120),
    island: choice("island", ["Malta", "Gozo"]),
    property_type: choice("property_type", propertyTypes),
    price_eur: integer("price_eur", 1),
    bedrooms: integer("bedrooms", 0, 32767),
    bathrooms: integer("bathrooms", 0, 32767),
    area_m2: integer("internal_area_m2", 1),
    external_area_m2: integer("external_area_m2"),
    property_condition: choice("property_condition", propertyConditions),
    floor_level: integer("floor_level", -32768, 32767),
    has_garage: bool("has_garage"),
    has_lift: bool("has_lift"),
    tenure: choice("tenure", ["Freehold", "Ground rent"]),
    longitude: decimal("longitude", 14.1, 14.65),
    latitude: decimal("latitude", 35.75, 36.16),
    location_precision: choice("location_precision", ["exact", "approximate"]),
    first_listed_on: firstListedOn,
    status: choice("status", statuses),
    image_url: url("image_url"),
    image_alt: text("image_alt", 300),
  };
}

export function publicationGaps(item) {
  const gaps = [];
  if (item.transaction_type !== "sale") gaps.push("sale transaction");
  if (!item.status) gaps.push("status");
  if (item.status === "available") {
    for (const field of ["title", "locality", "island", "property_type", "price_eur", "bedrooms", "bathrooms",
      "area_m2", "longitude", "latitude", "location_precision"]) {
      if (item[field] == null) gaps.push(field);
    }
  }
  return gaps;
}
