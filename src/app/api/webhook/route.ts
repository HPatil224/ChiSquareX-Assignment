import { z } from "zod";
import { deliverLead, saveDestination, destinationUrl } from "../../../lib/webhook";

export async function POST(request: Request) {
  const origin = request.headers.get("origin");
  if (origin && origin !== new URL(request.url).origin) return Response.json({ message: "Invalid origin." }, { status: 403 });
  const body = await request.json().catch(() => null);
  try {
    if (body?.action === "retry" && z.uuid().safeParse(body.id).success) {
      return Response.json({ message: await deliverLead(body.id) });
    }
    if (body?.action === "save" && typeof body.url === "string") {
      const value = body.url.trim();
      try { if (value) destinationUrl(value); }
      catch { return Response.json({ message: "Enter a public HTTPS destination." }, { status: 400 }); }
      await saveDestination(value);
      return Response.json({ message: value ? "Destination saved." : "Destination cleared." });
    }
    return Response.json({ message: "Invalid webhook request." }, { status: 400 });
  } catch {
    return Response.json({ message: "Could not confirm the webhook operation. Refresh to check its status." }, { status: 503 });
  }
}
