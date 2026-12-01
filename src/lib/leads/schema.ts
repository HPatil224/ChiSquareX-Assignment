import { z } from "zod";

export const intakeSchema = z.object({
  raw_text: z.string().trim().min(1, "raw_text must contain a message"),
  source: z.enum(["email", "form", "dm", "transcript"]),
  external_id: z.string().trim().min(1).optional(),
});

export const extractedSchema = z.strictObject({
  contact_name: z.string().nullable(),
  email: z.email().nullable(),
  company_name: z.string().nullable(),
  company_domain: z.string().nullable(),
  intent: z.enum(["SALES", "PARTNERSHIP", "SUPPORT", "SPAM", "UNKNOWN"]),
  urgency: z.enum(["HIGH", "MEDIUM", "LOW"]),
  budget: z.string().nullable(),
  summary: z.string(),
  confidence_score: z.number().min(0).max(1),
  missing_fields: z.array(z.enum(["contact_name", "email", "company_name", "company_domain", "budget"])),
}).superRefine((lead, ctx) => {
  const missing = new Set(lead.missing_fields);
  for (const field of ["contact_name", "email", "company_name", "company_domain", "budget"] as const) {
    if ((lead[field] === null) !== missing.has(field)) {
      ctx.addIssue({ code: "custom", path: ["missing_fields"], message: `Missing-field list disagrees with ${field}` });
    }
  }
});

export type LeadInput = z.infer<typeof intakeSchema>;
export type ExtractedLead = z.infer<typeof extractedSchema>;
