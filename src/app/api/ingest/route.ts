import { intakeSchema } from "../../../lib/leads/schema";
import { extractLead } from "../../../lib/leads/extract";
import { enrichLead } from "../../../lib/leads/enrich";

export const runtime = "nodejs";

export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "Request body must be valid JSON" }, { status: 400 });
  }

  const input = intakeSchema.safeParse(body);
  if (!input.success) {
    return Response.json({ error: "Invalid lead input", issues: input.error.issues.map(({ path, message }) => ({ path, message })) }, { status: 400 });
  }

  const apiKey = process.env.LLM_API_KEY;
  if (!apiKey) return Response.json({ error: "Set LLM_API_KEY in the server environment" }, { status: 503 });
  try {
    const extracted = await extractLead(input.data.raw_text, apiKey);
    const enrichment = await enrichLead(extracted);
    return Response.json({ stage: "enriched", persisted: false, extracted, enrichment });
  } catch (error) {
    return Response.json({
      stage: "extraction_failed",
      status: "NEEDS_REVIEW",
      persisted: false,
      error: error instanceof Error ? error.message : "Extraction failed",
    }, { status: 502 });
  }
}
