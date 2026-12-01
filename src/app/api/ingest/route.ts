import { intakeSchema } from "../../../lib/leads/schema";

export const runtime = "nodejs";

export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "Request body must be valid JSON" }, { status: 400 });
  }

  const input = intakeSchema.safeParse(body);
  if (!input.success) {
    return Response.json({ error: "Invalid lead input", issues: input.error.issues.map(({ path, message }) => ({ path, message })) }, { status: 400 });
  }

  return Response.json({ error: "Lead processing is not configured yet" }, { status: 503 });
}
