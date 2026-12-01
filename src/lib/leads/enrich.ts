import { Resolver } from "node:dns/promises";
import { get } from "node:https";
import { BlockList, isIP } from "node:net";
import { domainToASCII } from "node:url";
import type { ExtractedLead } from "./schema";

const freeProviders = new Set(["gmail.com", "googlemail.com", "outlook.com", "hotmail.com", "live.com", "yahoo.com", "icloud.com", "aol.com", "proton.me", "protonmail.com"]);
const blocked = new BlockList();
for (const [network, prefix] of [
  ["0.0.0.0", 8], ["10.0.0.0", 8], ["100.64.0.0", 10], ["127.0.0.0", 8],
  ["169.254.0.0", 16], ["172.16.0.0", 12], ["192.0.0.0", 24], ["192.0.2.0", 24],
  ["192.88.99.0", 24], ["192.168.0.0", 16], ["198.18.0.0", 15], ["198.51.100.0", 24],
  ["203.0.113.0", 24], ["224.0.0.0", 4], ["240.0.0.0", 4],
] as const) blocked.addSubnet(network, prefix);

function hostname(value: string) {
  if (/[\s/@:#?\\%]/.test(value)) throw new Error("Expected a domain name");
  const name = domainToASCII(value).toLowerCase();
  if (name.length > 253 || isIP(name) || !/^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/.test(name)) {
    throw new Error("Invalid domain name");
  }
  return name;
}

function readWebsite(host: string, address: string, signal: AbortSignal) {
  return new Promise<{ status: number; title: string | null }>((resolve, reject) => {
    // Pin the validated address while preserving the hostname for TLS and HTTP.
    const request = get({ hostname: address, servername: host, headers: { Host: host }, agent: false, signal }, (res) => {
      const status = res.statusCode ?? 0;
      const chunks: Buffer[] = [];
      let size = 0;
      function finish() {
        const html = Buffer.concat(chunks).toString("utf8");
        const title = /<title\b[^>]*>([\s\S]*?)<\/title\s*>/i.exec(html)?.[1].replace(/\s+/g, " ").trim();
        resolve({ status, title: title?.slice(0, 300) || null });
        res.destroy();
      }
      res.on("error", reject);
      if (!res.headers["content-type"]?.includes("text/html")) return finish();
      res.on("data", (chunk: Buffer) => {
        const part = chunk.subarray(0, 65536 - size);
        chunks.push(part);
        size += part.length;
        if (size >= 65536) finish();
      });
      res.on("end", finish);
    });
    request.on("error", reject);
  });
}

export async function enrichLead(lead: ExtractedLead) {
  const emailDomain = lead.email?.split("@").pop()?.toLowerCase();
  const free = freeProviders.has(emailDomain ?? "");
  const company = lead.company_domain || (free ? null : emailDomain);
  const resolver = new Resolver({ timeout: 2000, tries: 1 });
  const signal = AbortSignal.timeout(5000);
  const cancel = () => resolver.cancel();
  signal.addEventListener("abort", cancel, { once: true });
  const errors: string[] = [];
  let valid = false;
  let status: number | null = null;
  let title: string | null = null;
  try {
    await Promise.all([
      (async () => {
        if (!emailDomain) return;
        const records = await resolver.resolveMx(hostname(emailDomain));
        valid = records.some(({ exchange }) => Boolean(exchange && exchange !== "."));
        if (!valid) errors.push("Email domain has no usable mail exchanger");
      })().catch((err: Error) => errors.push(`Email DNS: ${err.message}`)),
      (async () => {
        if (!company || freeProviders.has(company.toLowerCase())) return;
        const host = hostname(company);
        const addresses = await resolver.resolve4(host);
        if (!addresses.length || addresses.some(ip => blocked.check(ip))) throw new Error("No safe public IPv4 destination");
        const page = await readWebsite(host, addresses[0], signal);
        status = page.status;
        title = page.title;
        if (status < 200 || status >= 300) errors.push(`Website returned HTTP ${status}`);
      })().catch((err: Error) => errors.push(`Website: ${err.message}`)),
    ]);
  } finally {
    signal.removeEventListener("abort", cancel);
  }
  return { domain_valid: valid, is_free_email: free, website_live: status !== null && Number(status) >= 200 && Number(status) < 300, website_status_code: status, website_title: title, enrichment_errors: errors };
}
