import { readFile, stat } from "node:fs/promises";
import { parseArgs } from "node:util";
import { existsSync } from "node:fs";
import { prepareFeed } from "../integrations/import-feed.mjs";

function rpcClient() {
  const url = new URL(process.env.SUPABASE_URL ?? "");
  const loopback = ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname);
  if ((url.protocol !== "https:" && !(loopback && url.protocol === "http:")) ||
    url.username || url.password || url.search || url.hash || url.pathname !== "/") {
    throw new Error("Use the Supabase project origin as SUPABASE_URL");
  }

  const key = process.env.SUPABASE_IMPORT_KEY ?? "";
  const opaque = /^sb_secret_[A-Za-z0-9_-]+$/.test(key);
  let serviceRole = false;
  try {
    if (key.split(".").length === 3) serviceRole = JSON.parse(Buffer.from(key.split(".")[1], "base64url").toString()).role === "service_role";
  } catch {
    // Invalid tokens are rejected below.
  }
  if (!opaque && !serviceRole) throw new Error("Set a Supabase secret or legacy service-role key in the private import environment");

  return async (name, body) => {
    const response = await fetch(new URL(`/rest/v1/rpc/${name}`, url), {
      method: "POST",
      headers: {
        apikey: key,
        ...(serviceRole ? { Authorization: `Bearer ${key}` } : {}),
        "Content-Type": "application/json",
      },
      body: JSON.stringify(body),
      redirect: "error",
      signal: AbortSignal.timeout(30000),
    });
    const data = await response.json().catch(() => null);
    if (!response.ok) {
      const code = typeof data?.code === "string" && /^[A-Z0-9]{5,8}$/.test(data.code) ? data.code : "http_error";
      // Show only errors explicitly raised for operators, never upstream response details.
      const message = data?.code === "P0001" && /^Import: [A-Za-z0-9 ,._-]+$/.test(data?.message)
        ? ` ${data.message}` : "";
      throw new Error(`Supabase import request failed (${response.status}, ${code}).${message}`);
    }
    return data;
  };
}

async function main() {
  const { positionals, values } = parseArgs({
    allowPositionals: true,
    options: {
      adapter: { type: "string", default: "agency-csv" },
      reviewer: { type: "string" },
      "verified-at": { type: "string" },
      "env-file": { type: "string", default: ".env.import.local" },
    },
  });
  const [command, file, target] = positionals;
  if (!["check", "stage", "publish"].includes(command) || !file ||
    (command !== "check" && !target) || positionals.length > (command === "check" ? 2 : 3)) {
    throw new Error("Usage: npm run import:listings -- check FILE | stage FILE SOURCE | publish REVIEW_CSV BATCH_ID --reviewer NAME --verified-at ISO_TIMESTAMP");
  }
  if ((await stat(file)).size > 8_000_000) throw new Error("Import files must be smaller than 8 MB");
  const feed = prepareFeed(values.adapter, await readFile(file));
  if (command === "check") {
    console.log(JSON.stringify({ records: feed.rows.length, held: feed.held }, null, 2));
    return;
  }

  if (existsSync(".env.local")) process.loadEnvFile(".env.local");
  if (existsSync(values["env-file"])) process.loadEnvFile(values["env-file"]);
  const rpc = rpcClient();
  if (command === "stage") {
    const batch = await rpc("stage_listing_import", { p_source: target, p_sha256: feed.sha256, p_rows: feed.rows });
    console.log(JSON.stringify({ batch, records: feed.rows.length, held: feed.held }, null, 2));
    return;
  }

  const reviewer = values.reviewer?.trim();
  const checkedAt = values["verified-at"];
  if (!reviewer || reviewer.length > 160 || !checkedAt || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$/.test(checkedAt) ||
    !Number.isFinite(Date.parse(checkedAt))) throw new Error("Publish requires --reviewer and an ISO timestamp with an explicit timezone");
  if (feed.held.length) throw new Error("The verification CSV includes incomplete or non-sale records. Review and leave them staged.");
  const result = await rpc("publish_reviewed_listing_import", {
    p_batch: target,
    p_reviewed: feed.rows,
    p_reviewer: reviewer,
    p_verified_at: checkedAt,
  });
  console.log(JSON.stringify(result, null, 2));
}

main().catch((error) => { console.error(error.message); process.exitCode = 1; });
