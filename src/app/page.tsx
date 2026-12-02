import Link from "next/link";
import IntakeForm from "./intake-form";
import { statuses, isLeadStatus, type LeadStatus } from "../lib/leads/status";
import "./dashboard.css";

export const dynamic = "force-dynamic";
const pageSize = 20;
type Row = { id: string; source: string; status: LeadStatus; created_at: string; routing_reason: string;
  extracted: { contact_name: string | null; company_name: string | null; summary: string } };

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
    select: "id,source,status,created_at,routing_reason,extracted",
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
  const rows = await getLeads(status, page).catch(() => null);
  return <><header><b>ChiSquareX</b><span>Lead operations</span></header><main>
    <h1>Lead intake &amp; triage</h1>
    <div className="workspace"><IntakeForm/><section className="panel inbox"><h2>Lead inbox</h2>
      <nav aria-label="Filter leads by status">{[undefined, ...Object.keys(statuses) as LeadStatus[]].map(filter =>
        <Link scroll={false} key={filter ?? "all"} aria-current={status === filter ? "page" : undefined} href={inboxLink(filter)}>{filter ? statuses[filter] : "All"}</Link>
      )}</nav>
      {rows === null ? <p role="alert">The inbox could not load. Refresh to try again.</p> : <>
        {rows.length === 0 && <p className="empty">{status ? `No leads in ${statuses[status]} on this page.` : "No leads on this page."}</p>}
        {rows.slice(0,pageSize).map(row => <article key={row.id}>
          <div className="rowhead"><strong>{row.extracted.company_name || row.extracted.contact_name || "Unnamed lead"}</strong><span className="badge" data-status={row.status}>{statuses[row.status]}</span></div>
          <p>{row.extracted.summary}</p><p className="reason">{row.routing_reason}</p>
          <small>{row.source.toUpperCase()} · {new Date(row.created_at).toLocaleString("en-GB",{timeZone:"UTC"})} UTC</small>
        </article>)}
        {(page > 1 || rows.length > pageSize) && <footer>{page > 1 && <Link href={inboxLink(status,page-1)}>Previous</Link>}<span>Page {page}</span>{rows.length > pageSize && <Link href={inboxLink(status,page+1)}>Next</Link>}</footer>}
      </>}
    </section></div></main></>;
}
