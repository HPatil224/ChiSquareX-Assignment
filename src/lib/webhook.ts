import "server-only";
import { Resolver } from "node:dns/promises";
import { request } from "node:https";
import { isIP } from "node:net";
import { publicAddress } from "./leads/public-address";

export type Attempt = { at: string; host: string | null; http: number | null; error: string | null };
export type Delivery = {
  webhook_state: "pending" | "sending" | "delivered" | "failed" | null;
  webhook_version: number;
  webhook_started_at: string | null;
  webhook_attempts: Attempt[];
};

async function database(path: string, method = "GET", body?: unknown) {
  const url = new URL("/rest/v1/" + path, process.env.SUPABASE_URL);
  const key = process.env.SUPABASE_SECRET_KEY;
  if (!key || url.protocol !== "https:") throw new Error("Database unavailable");
  const response = await fetch(url, {
    method, cache: "no-store", redirect: "error", signal: AbortSignal.timeout(8000),
    headers: { apikey: key, "Content-Type": "application/json", Prefer: "return=representation,resolution=merge-duplicates" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  if (!response.ok) throw new Error("Webhook database request failed");
  return response.json();
}

export function destinationUrl(value: string) {
  const url = new URL(value);
  if (url.protocol !== "https:" || url.username || url.password || url.hash ||
      (!isIP(url.hostname) && !/^[a-z0-9.-]+\.[a-z]{2,}$/i.test(url.hostname)) ||
      (isIP(url.hostname) && !publicAddress(url.hostname))) {
    throw new Error("Enter a public HTTPS destination.");
  }
  return url;
}
export async function getDestination(): Promise<string | null> {
  const [settings] = await database("webhook_settings?id=eq.1&select=destination");
  return settings?.destination ?? null;
}

export async function saveDestination(value: string) {
  if (!value) { await database("webhook_settings?id=eq.1", "DELETE"); return; }
  const url = destinationUrl(value);
  await database("webhook_settings", "POST", { id: 1, destination: url.href });
}

async function postLead(url: URL, payload: object, eventId: string) {
  const resolver = new Resolver({ timeout: 2000, tries: 1 });
  const addresses = isIP(url.hostname) ? [url.hostname] : await resolver.resolve4(url.hostname);
  if (!addresses.length || !addresses.every(publicAddress)) throw new Error("Destination has no safe public IPv4 address.");
  return new Promise<number>((resolve, reject) => {
    const req = request({
      hostname: addresses[0], port: url.port || 443, servername: url.hostname,
      path: url.pathname + url.search, method: "POST", agent: false,
      headers: { Host: url.host, "Content-Type": "application/json", "Idempotency-Key": eventId },
      signal: AbortSignal.timeout(5000),
    }, res => { resolve(res.statusCode ?? 0); res.destroy(); });
    req.on("error", reject);
    req.end(JSON.stringify(payload));
  });
}

export function canSend(row: Delivery) {
  return row.webhook_state === "pending" || row.webhook_state === "failed" ||
    (row.webhook_state === "sending" && Date.now() - Date.parse(row.webhook_started_at ?? "") > 60000);
}

export async function deliverLead(id: string) {
  const path = "leads?id=eq." + encodeURIComponent(id) + "&status=in.(APPROVED,AUTO_QUALIFIED)";
  const [row] = await database(path);
  if (!row || !canSend(row)) return "No delivery is due.";
  const version = row.webhook_version + 1;
  const at = new Date().toISOString();
  const claimed = await database(path + "&webhook_version=eq." + row.webhook_version + "&select=id", "PATCH",
    { webhook_version: version, webhook_state: "sending", webhook_started_at: at });
  if (!claimed.length) return "Another request is handling delivery.";
  const attempt: Attempt = { at, host: null, http: null, error: null };
  try {
    const destination = await getDestination();
    if (!destination) { attempt.error = "No webhook destination configured."; }
    else {
      const url = destinationUrl(destination);
      attempt.host = url.hostname;
      const { source, external_id, status, extracted, enrichment, routing_reason } = row;
      attempt.http = await postLead(url, { lead_id: id, source, external_id, status, extracted, enrichment, routing_reason }, id + ":" + status);
      if (attempt.http < 200 || attempt.http >= 300) attempt.error = "Receiver returned HTTP " + attempt.http;
    }
  } catch { attempt.error = "Could not reach a safe HTTPS receiver or confirm its response."; }
  const finished = await database(path + "&webhook_version=eq." + version + "&select=id", "PATCH", {
    webhook_state: attempt.error ? "failed" : "delivered", webhook_attempts: [...row.webhook_attempts, attempt],
  });
  if (!finished.length) return "A newer attempt has taken over.";
  return attempt.error ?? "Delivered.";
}
