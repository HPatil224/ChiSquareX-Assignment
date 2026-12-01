export const dynamic = "force-dynamic";

export async function GET() {
  const projectUrl = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SECRET_KEY;
  if (!projectUrl || !key) {
    return Response.json({ error: "Set SUPABASE_URL and SUPABASE_SECRET_KEY in .env.local" }, { status: 503 });
  }

  try {
    const url = new URL("/rest/v1/leads?select=id&limit=0", projectUrl);
    if (url.protocol !== "https:") {
      return Response.json({ error: "Use the HTTPS project URL from Supabase" }, { status: 503 });
    }
    const response = await fetch(url, {
      headers: { apikey: key, Accept: "application/json" },
      redirect: "error",
      cache: "no-store",
      signal: AbortSignal.timeout(8000),
    });
    if (!response.ok) {
      return Response.json({ error: "Supabase query failed", upstream_status: response.status }, { status: 503 });
    }
    if (!Array.isArray(await response.json())) {
      throw new Error("Unexpected data API response");
    }
    return Response.json({ database: "connected", table: "leads" });
  } catch {
    return Response.json({ error: "Could not reach the Supabase Data API. Check the project URL and availability." }, { status: 503 });
  }
}
