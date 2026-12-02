import { prepareCsv } from "../../../lib/leads/csv";

const maxBytes = 512 * 1024;
export async function POST(request: Request) {
  if (!request.body) return Response.json({ error: "Upload a CSV file." }, { status: 400 });
  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.length;
      if (size > maxBytes) {
        await reader.cancel();
        return Response.json({ error: "CSV size limit is 512 KiB." }, { status: 413 });
      }
      chunks.push(value);
    }
    const csv = new TextDecoder("utf-8", { fatal: true }).decode(Buffer.concat(chunks));
    return Response.json({ rows: prepareCsv(csv) });
  } catch (error) {
    return Response.json({ error: error instanceof Error ? error.message : "Invalid UTF-8 CSV." }, { status: 400 });
  }
}
