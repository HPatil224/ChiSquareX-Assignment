import type { enrichLead } from "./enrich";
import type { ExtractedLead } from "./schema";

export function routeLead(lead: ExtractedLead, checks: Awaited<ReturnType<typeof enrichLead>>, extractionError?: string) {
  const review = (reason: string) => ({ status: "NEEDS_REVIEW", routing_reason: reason });
  if (extractionError) return review(extractionError);
  if (lead.intent === "SPAM") return { status: "REJECTED", routing_reason: "Message classified as spam." };
  if (lead.intent === "UNKNOWN" && lead.confidence_score >= 0.75) {
    return { status: "REJECTED", routing_reason: "No actionable business intent identified." };
  }
  if (lead.intent !== "SALES" && lead.intent !== "PARTNERSHIP") return review("Intent requires human review: " + lead.intent);
  if (lead.confidence_score < 0.75) return review("Extraction confidence below 0.75.");
  if (!lead.email) return review("Missing contact email.");
  if (checks.is_free_email) return review("Personal email provider requires review.");
  if (checks.domain_valid || checks.website_live) {
    return { status: "AUTO_QUALIFIED", routing_reason: checks.domain_valid ? "Eligible inquiry with verified business email domain." : "Eligible inquiry with verified company website." };
  }
  return review("Business email domain and website could not be verified.");
}
