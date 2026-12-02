export const statuses = {
  AUTO_QUALIFIED: "Auto-Qualified", NEEDS_REVIEW: "Needs Review",
  APPROVED: "Approved", REJECTED: "Rejected",
} as const;
export type LeadStatus = keyof typeof statuses;
export function isLeadStatus(value: unknown): value is LeadStatus {
  return typeof value === "string" && Object.hasOwn(statuses, value);
}
