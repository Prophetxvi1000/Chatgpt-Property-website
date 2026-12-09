import { createHash } from "node:crypto";
import { readAgencyCsv } from "./adapters/agency-csv.mjs";
import { normalizeListing, publicationGaps } from "./normalize.mjs";

const adapters = new Map([["agency-csv", readAgencyCsv]]);
const batchLimit = 500;

export function prepareFeed(adapter, contents) {
  const parse = adapters.get(adapter);
  if (!parse) throw new Error("Unknown import adapter");
  const rawRows = parse(contents);
  if (!rawRows.length || rawRows.length > batchLimit) throw new Error(`Supply 1–${batchLimit} data rows per import file`);
  const seen = new Set();
  const rows = rawRows.map((row, i) => {
    try {
      const listing = normalizeListing(row);
      if (seen.has(listing.external_id)) throw new Error("duplicate listing reference in import");
      seen.add(listing.external_id);
      return listing;
    } catch (error) {
      throw new Error(`Record ${i + 1}: ${error.message}`);
    }
  });
  return {
    rows,
    sha256: createHash("sha256").update(contents).digest("hex"),
    held: rows.flatMap((row) => {
      const gaps = publicationGaps(row);
      return gaps.length ? [{ reference: row.external_id, missing: gaps }] : [];
    }),
  };
}
