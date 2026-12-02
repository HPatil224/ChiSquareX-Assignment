import { reviewLead } from "../../../../review-action";

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const origin = request.headers.get("origin");
  if (origin && origin !== new URL(request.url).origin) {
    return Response.json({ message: "Submit reviews from this dashboard." }, { status: 403 });
  }
  const { id } = await params;
  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return Response.json({ message: "Expected review form data." }, { status: 400 });
  }
  const message = await reviewLead(id, form);
  return Response.json({ message }, { status: message === "Review saved." ? 200 : 400 });
}
