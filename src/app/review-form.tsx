"use client";

import { useActionState } from "react";
import { useRouter } from "next/navigation";
import type { ExtractedLead } from "../lib/leads/schema";

const labels = {
  contact_name: "Contact name", email: "Email", company_name: "Company name",
  company_domain: "Company domain", budget: "Budget",
} as const;

export function ReviewForm({ id, lead }: { id: string; lead: ExtractedLead }) {
  const router = useRouter();
  const [message, action, pending] = useActionState(async (_previous: string, form: FormData) => {
    try {
      const response = await fetch(`/api/leads/${id}/review`, { method: "POST", body: form });
      const result = await response.json();
      if (response.ok) router.refresh();
      return String(result.message);
    } catch {
      return "Could not confirm the decision. Refresh to check the lead.";
    }
  }, "");
  return <form action={action} className="review-form">
    <fieldset disabled={pending}><legend>Review lead</legend>
      {Object.entries(labels).map(([field, label]) => <label key={field}>{label}
        <input name={field} type={field === "email" ? "email" : "text"} defaultValue={lead[field as keyof typeof labels] ?? ""}/>
      </label>)}
      <label>Intent<select name="intent" defaultValue={lead.intent}>
        {["SALES", "PARTNERSHIP", "SUPPORT", "SPAM", "UNKNOWN"].map(value => <option key={value}>{value}</option>)}
      </select></label>
      <label>Urgency<select name="urgency" defaultValue={lead.urgency}>
        {["HIGH", "MEDIUM", "LOW"].map(value => <option key={value}>{value}</option>)}
      </select></label>
      <label>Confidence score<input name="confidence_score" type="number" required min="0" max="1" step="any" defaultValue={lead.confidence_score}/></label>
      <label>Summary<textarea name="summary" defaultValue={lead.summary} required/></label>
      <div className="review-buttons"><button name="decision" value="APPROVED">Approve</button>
        <button name="decision" value="REJECTED">Reject</button></div>
    </fieldset>
    <p role="status">{pending ? "Saving review…" : message}</p>
  </form>;
}
