import Link from "next/link";
import IntakeForm from "./intake-form";
import { ReviewForm } from "./review-form";
import { WebhookControl } from "./webhook-control";
import { canSend, getDestination, type Delivery } from "../lib/webhook";
import { statuses, isLeadStatus, type LeadStatus } from "../lib/leads/status";
import type { ExtractedLead } from "../lib/leads/schema";
import type { enrichLead } from "../lib/leads/enrich";
import "./dashboard.css";

export const dynamic = "force-dynamic";
const pageSize = 20;
type Row = Delivery & { id: string; source: string; status: LeadStatus; created_at: string; routing_reason: string;
  raw_text: string; external_id: string | null; extracted: ExtractedLead;
  enrichment: Awaited<ReturnType<typeof enrichLead>> };

function inboxLink(status: LeadStatus | undefined, page = 1) {
  const params = new URLSearchParams();
  if (status) params.set("status", status);
  if (page > 1) params.set("page", String(page));
  return params.size ? "/?" + params : "/";
}

async function getLeads(status: LeadStatus | undefined, page: number): Promise<Row[]> {
  const url = new URL("/rest/v1/leads", process.env.SUPABASE_URL);
  if (url.protocol !== "https:" || !process.env.SUPABASE_SECRET_KEY) throw new Error("Database configuration unavailable");
  url.search = new URLSearchParams({
    select: "id,source,status,created_at,routing_reason,extracted,raw_text,external_id,enrichment,webhook_state,webhook_started_at,webhook_version,webhook_attempts",
    order: "created_at.desc,id.desc", limit: String(pageSize + 1), offset: String((page - 1) * pageSize),
  }).toString();
  if (status) url.searchParams.set("status", "eq." + status);
  const response = await fetch(url, { headers: { apikey: process.env.SUPABASE_SECRET_KEY }, cache: "no-store", redirect: "error", signal: AbortSignal.timeout(8000) });
  if (!response.ok) throw new Error("Inbox lookup failed");
  return response.json();
}

export default async function Home({ searchParams }: { searchParams: Promise<{ status?: string; page?: string }> }) {
  const query = await searchParams;
  const status = isLeadStatus(query.status) ? query.status : undefined;
  const page = Math.max(1, Math.min(1000000, Number.parseInt(query.page ?? "", 10) || 1));
  const [rows, host] = await Promise.all([
    getLeads(status, page).catch(() => null),
    getDestination().then(url => url ? new URL(url).hostname : null).catch(() => "Settings unavailable"),
  ]);
  return <><header><b>ChiSquareX</b><span>Lead operations</span></header><main>
    <h1>Lead intake &amp; triage</h1>
    <div className="workspace"><div><IntakeForm/><WebhookControl host={host}/></div><section className="panel inbox"><h2>Lead inbox</h2>
      <nav aria-label="Filter leads by status">{[undefined, ...Object.keys(statuses) as LeadStatus[]].map(filter =>
        <Link scroll={false} key={filter ?? "all"} aria-current={status === filter ? "page" : undefined} href={inboxLink(filter)}>{filter ? statuses[filter] : "All"}</Link>
      )}</nav>
      {rows === null ? <p role="alert">The inbox could not load. Refresh to try again.</p> : <>
        {rows.length === 0 && <p className="empty">{status ? `No leads in ${statuses[status]} on this page.` : "No leads on this page."}</p>}
        {rows.slice(0,pageSize).map(row => <article key={row.id}>
          <div className="rowhead"><strong>{row.extracted.company_name || row.extracted.contact_name || "Unnamed lead"}</strong><span className="badge" data-status={row.status}>{statuses[row.status]}</span></div>
          <p>{row.extracted.summary}</p><p className="reason">{row.routing_reason}</p>
          <small>{row.source.toUpperCase()} · {new Date(row.created_at).toLocaleString("en-GB",{timeZone:"UTC"})} UTC</small>
          <details className="lead-details">
            <summary>View lead details</summary>
            <dl>
              <dt>Lead ID</dt><dd>{row.id}</dd>
              {row.external_id && <><dt>External ID</dt><dd>{row.external_id}</dd></>}
              <dt>Saved at</dt><dd><time dateTime={row.created_at}>{new Date(row.created_at).toISOString()}</time></dd>
              <dt>Original message</dt><dd className="original-message">{row.raw_text}</dd>
              <dt>Extracted JSON</dt><dd><pre>{JSON.stringify(row.extracted, null, 2)}</pre></dd>
              <dt>Verification results</dt><dd><pre>{JSON.stringify(row.enrichment, null, 2)}</pre></dd>
              <dt>Routing decision</dt><dd>{statuses[row.status]} · {row.routing_reason}</dd>
              <dt>Webhook delivery</dt><dd>{row.webhook_state ?? "No delivery attempt recorded."}
                {row.webhook_attempts.length > 0 && <ol>{row.webhook_attempts.map((attempt, index) => <li key={index}>
                  {attempt.at} · {attempt.host ?? "No receiver"} · {attempt.http !== null && `HTTP ${attempt.http} `}{attempt.error ?? "Delivered"}
                </li>)}</ol>}
                {canSend(row) && <WebhookControl id={row.id}/>}
              </dd>
            </dl>
            {row.status === "NEEDS_REVIEW" && <ReviewForm id={row.id} lead={row.extracted}/>}
          </details>
        </article>)}
        {(page > 1 || rows.length > pageSize) && <footer>{page > 1 && <Link href={inboxLink(status,page-1)}>Previous</Link>}<span>Page {page}</span>{rows.length > pageSize && <Link href={inboxLink(status,page+1)}>Next</Link>}</footer>}
      </>}
    </section></div></main></>;
}
