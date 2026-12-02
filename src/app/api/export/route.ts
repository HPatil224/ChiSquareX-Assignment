import { getLeads } from "../../../lib/leads/list";
import { isLeadStatus } from "../../../lib/leads/status";

function csvCell(value: string | null) {
  let text = value ?? "";
  if (/^[\s]*[=+@-]|^[\t\r\n]/.test(text)) text = "'" + text;
  return '"' + text.replaceAll('"', '""') + '"';
}

export async function GET(request: Request) {
  const filter = new URL(request.url).searchParams.get("status");
  if (filter !== null && !isLeadStatus(filter)) {
    return Response.json({ error: "Unknown status filter." }, { status: 400 });
  }
  const lines = ["lead_id,created_at,source,status,contact_name,company_name,summary,routing_reason"];
  let before: { created_at: string; id: string } | undefined;
  try {
    for (;;) {
      const rows = await getLeads(filter ?? undefined, 250, 0, before);
      for (const row of rows) {
        lines.push([row.id, row.created_at, row.source, row.status, row.extracted.contact_name,
          row.extracted.company_name, row.extracted.summary, row.routing_reason].map(csvCell).join(","));
      }
      if (!rows.length) break;
      before = rows[rows.length - 1];
    }
  } catch {
    return Response.json({ error: "Could not generate the complete export. Try again." }, { status: 503 });
  }
  return new Response("\uFEFF" + lines.join("\r\n") + "\r\n", { headers: {
    "Content-Type": "text/csv; charset=utf-8",
    "Content-Disposition": `attachment; filename="leads-${filter?.toLowerCase() ?? "all"}.csv"`,
    "Cache-Control": "no-store",
  } });
}
