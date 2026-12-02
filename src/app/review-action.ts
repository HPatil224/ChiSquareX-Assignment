import "server-only";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { extractedSchema } from "../lib/leads/schema";
import { enrichLead } from "../lib/leads/enrich";
import { deliverLead } from "../lib/webhook";

export async function reviewLead(id: string, form: FormData): Promise<string> {
  const decision = form.get("decision");
  if (!z.uuid().safeParse(id).success || (decision !== "APPROVED" && decision !== "REJECTED")) {
    return "Invalid review request.";
  }
  const nullable = ["contact_name", "email", "company_name", "company_domain", "budget"] as const;
  const fields = Object.fromEntries(nullable.map(field => [field, String(form.get(field) ?? "").trim() || null]));
  const parsed = extractedSchema.safeParse({
    ...fields, missing_fields: nullable.filter(field => fields[field] === null),
    intent: form.get("intent"), urgency: form.get("urgency"), summary: form.get("summary"),
    confidence_score: form.get("confidence_score") ? Number(form.get("confidence_score")) : null,
  });
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    return `Check ${issue.path.join(".")}: ${issue.message}`;
  }
  try {
    const url = new URL("/rest/v1/leads", process.env.SUPABASE_URL);
    const key = process.env.SUPABASE_SECRET_KEY;
    if (!key || url.protocol !== "https:") throw new Error("Missing database configuration");
    url.search = new URLSearchParams({ id: "eq." + id, status: "eq.NEEDS_REVIEW", select: "extracted,routing_reason" }).toString();
    const options = { headers: { apikey: key }, cache: "no-store", redirect: "error" } as const;
    const current = await fetch(url, { ...options, signal: AbortSignal.timeout(8000) });
    if (!current.ok) throw new Error("Database read failed");
    const [previous] = await current.json();
    if (!previous) return "This lead is no longer awaiting review. Refresh the inbox.";

    const extracted = parsed.data;
    const changedDomain = previous.extracted.email !== extracted.email || previous.extracted.company_domain !== extracted.company_domain;
    const update = {
      extracted, status: decision,
      webhook_state: decision === "APPROVED" ? "pending" : null,
      routing_reason: `${previous.routing_reason} Reviewer ${decision.toLowerCase()} this lead at ${new Date().toISOString()}.`,
      ...(changedDomain ? { enrichment: await enrichLead(extracted) } : {}),
    };
    url.searchParams.set("select", "id");
    const saved = await fetch(url, {
      ...options, method: "PATCH", signal: AbortSignal.timeout(8000),
      headers: { ...options.headers, "Content-Type": "application/json", Prefer: "return=representation" },
      body: JSON.stringify(update),
    });
    if (!saved.ok) throw new Error("Database update failed");
    if (!(await saved.json()).length) return "Another reviewer already decided this lead. Refresh the inbox.";
  } catch {
    return "Could not confirm the review was saved. Refresh to check the current status.";
  }
  revalidatePath("/");
  if (decision === "APPROVED") {
    await deliverLead(id).catch(() => console.error("Webhook attempt unconfirmed for", id));
  }
  return "Review saved.";
}
