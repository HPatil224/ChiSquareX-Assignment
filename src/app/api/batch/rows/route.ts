import { ingestLead } from "../../../../lib/leads/ingest";

// Bound each batch worker to one active row and at most 15 row starts per minute.
export const maxDuration = 60;
let processing = false;
export async function POST(request: Request) {
  let body: unknown;
  try { body = await request.json(); }
  catch { return Response.json({ error: "Invalid row JSON." }, { status: 400 }); }
  if (processing) return Response.json({ error: "Batch worker busy." }, {
    status: 429, headers: { "Retry-After": "4" },
  });
  processing = true;
  try {
    const [response] = await Promise.all([
      ingestLead(body),
      new Promise(resolve => setTimeout(resolve, 4000)),
    ]);
    return response;
  } finally { processing = false; }
}
