import { parse } from "csv-parse/sync";

export function readAgencyCsv(contents) {
  return parse(contents, {
    bom: true,
    skip_empty_lines: true,
    max_record_size: 50000,
    columns(headers) {
      const fields = headers.map((header) => header.trim());
      if (new Set(fields).size !== fields.length) throw new Error("CSV contains duplicate headers");
      for (const required of ["reference", "source_url"]) {
        if (!fields.includes(required)) throw new Error(`CSV header missing ${required}`);
      }
      return fields;
    },
  });
}
