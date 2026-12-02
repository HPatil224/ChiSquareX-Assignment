import type { LeadStatus } from "./status";
import type { Delivery } from "../webhook";
import type { ExtractedLead } from "./schema";
import type { enrichLead } from "./enrich";
type Row = Delivery & { id: string; source: string; status: LeadStatus; created_at: string; routing_reason: string;
  raw_text: string; external_id: string | null; extracted: ExtractedLead;
  enrichment: Awaited<ReturnType<typeof enrichLead>> };

export async function getLeads(status: LeadStatus | undefined, limit: number, offset = 0, before?: { created_at: string; id: string }): Promise<Row[]> {
  const url = new URL("/rest/v1/leads", process.env.SUPABASE_URL);
  if (url.protocol !== "https:" || !process.env.SUPABASE_SECRET_KEY) throw new Error("Database configuration unavailable");
  url.search = new URLSearchParams({
    select: "id,source,status,created_at,routing_reason,extracted,raw_text,external_id,enrichment,webhook_state,webhook_started_at,webhook_version,webhook_attempts",
    order: "created_at.desc,id.desc", limit: String(limit), offset: String(offset),
  }).toString();
  if (status) url.searchParams.set("status", "eq." + status);
  if (before) url.searchParams.set("or", `(created_at.lt.${before.created_at},and(created_at.eq.${before.created_at},id.lt.${before.id}))`);
  const response = await fetch(url, { headers: { apikey: process.env.SUPABASE_SECRET_KEY }, cache: "no-store", redirect: "error", signal: AbortSignal.timeout(8000) });
  if (!response.ok) throw new Error("Inbox lookup failed");
  return response.json();
}

