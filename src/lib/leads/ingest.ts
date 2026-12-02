import { createHash } from "node:crypto";
import { intakeSchema, type ExtractedLead } from "./schema";
import { routeLead } from "./route-lead";
import { extractLead } from "./extract";
import { enrichLead } from "./enrich";
import { deliverLead } from "../webhook";

export async function ingestLead(body: unknown) {
  const input = intakeSchema.safeParse(body);
  if (!input.success) {
    return Response.json({ error: "Invalid lead input", issues: input.error.issues.map(({ path, message }) => ({ path, message })) }, { status: 400 });
  }

  const apiKey = process.env.LLM_API_KEY;
  const databaseUrl = process.env.SUPABASE_URL;
  const databaseKey = process.env.SUPABASE_SECRET_KEY;
  if (!databaseUrl?.startsWith("https://") || !databaseKey) {
    return Response.json({ error: "Database configuration is missing or invalid" }, { status: 503 });
  }
  const digest = createHash("sha256").update(input.data.raw_text.replace(/\r\n?/g, "\n")).digest("hex");
  const id = [digest.slice(0, 8), digest.slice(8, 12), "8" + digest.slice(13, 16), "a" + digest.slice(17, 20), digest.slice(20, 32)].join("-");
  async function findDuplicate() {
    const url = new URL("/rest/v1/leads", databaseUrl);
    url.search = new URLSearchParams({ id: "eq." + id, select: "id,status,extracted,enrichment,routing_reason" }).toString();
    const lookup = await fetch(url, { headers: { apikey: databaseKey! }, cache: "no-store", redirect: "error", signal: AbortSignal.timeout(8000) });
    if (!lookup.ok) throw new Error("Lead lookup failed");
    const [row] = await lookup.json();
    return row ? Response.json({ lead_id: row.id, status: row.status, extracted: row.extracted, enrichment: row.enrichment, routing_reason: row.routing_reason, duplicate: true }) : null;
  }
  try {
    const existing = await findDuplicate();
    if (existing) return existing;
  } catch {
    return Response.json({ error: "Could not check for an existing lead" }, { status: 503 });
  }
  let extracted: ExtractedLead;
  let extractionError: string | undefined;
  try {
    if (!apiKey) throw new Error("Missing provider configuration");
    extracted = await extractLead(input.data.raw_text, apiKey);
  } catch (error) {
    extractionError = "Extraction unavailable: " + (error instanceof Error ? error.message : "Provider failed");
    extracted = {
      contact_name: null, email: null, company_name: null, company_domain: null, budget: null,
      missing_fields: ["contact_name", "email", "company_name", "company_domain", "budget"],
      intent: "UNKNOWN", urgency: "LOW", confidence_score: 0, summary: "Extraction unavailable. Review original message.",
    };
  }
  const enrichment = await enrichLead(extracted);
  const result = { extracted, enrichment, ...routeLead(extracted, enrichment, extractionError) };
  try {
    const response = await fetch(new URL("/rest/v1/leads?select=id", databaseUrl), {
      method: "POST", redirect: "error", signal: AbortSignal.timeout(8000),
      headers: { apikey: databaseKey, "Content-Type": "application/json", Prefer: "return=representation" },
      body: JSON.stringify({ id, ...input.data, ...result, webhook_state: result.status === "AUTO_QUALIFIED" ? "pending" : null }),
    });
    if (response.status === 409) {
      const existing = await findDuplicate();
      if (existing) return existing;
    }
    if (!response.ok) throw new Error("Insert failed");
    const [row] = await response.json();
    if (typeof row?.id !== "string") throw new Error("Missing saved ID");
    if (result.status === "AUTO_QUALIFIED") {
      await deliverLead(row.id).catch(() => console.error("Webhook attempt unconfirmed for", row.id));
    }
    return Response.json({ lead_id: row.id, ...result }, { status: 201 });
  } catch {
    return Response.json({ error: "Could not confirm the lead was saved in Supabase" }, { status: 503 });
  }
}

