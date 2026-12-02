import { intakeSchema, type LeadInput } from "./schema";

export type BatchRow = {
  number: number;
  input?: LeadInput;
  state: "queued" | "processing" | "saved" | "failed";
  detail: string;
  leadId?: string;
};

// Parse one logical record. Quoted fields can contain commas, doubled quotes and newlines.
function record(text: string, start: number) {
  const fields: string[] = [];
  let cursor = start;
  for (;;) {
    let value = "";
    if (text[cursor] === '"') {
      cursor++;
      for (;;) {
        const end = text.indexOf('"', cursor);
        if (end < 0) throw new Error("Unclosed quoted field.");
        value += text.slice(cursor, end);
        cursor = end + 1;
        if (text[cursor] !== '"') break;
        value += '"';
        cursor++;
      }
      if (cursor < text.length && ![",", "\n"].includes(text[cursor])) throw new Error("Unexpected text after a quoted field.");
    } else {
      const begin = cursor;
      while (cursor < text.length && text[cursor] !== "," && text[cursor] !== "\n") {
        if (text[cursor] === '"') throw new Error("Unexpected quote in a field.");
        cursor++;
      }
      value = text.slice(begin, cursor);
    }
    fields.push(value);
    if (text[cursor] !== ",") return { fields, next: cursor + 1 };
    cursor++;
  }
}

export function prepareCsv(csv: string): BatchRow[] {
  const text = csv.replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n");
  const header = record(text, 0);
  const columns = header.fields.map(field => field.trim());
  if (!columns.includes("source") || !columns.includes("raw_text") || columns.some(c => !c) || new Set(columns).size !== columns.length) {
    throw new Error("Use unique, nonempty headers including source and raw_text. external_id is optional.");
  }
  const rows: BatchRow[] = [];
  let cursor = header.next;
  while (cursor < text.length) {
    if (text[cursor] === "\n") { cursor++; continue; }
    if (rows.length >= 100) throw new Error("Upload up to 100 data rows at a time.");
    const number = rows.length + 1;
    const start = cursor;
    try {
      const parsed = record(text, cursor);
      cursor = parsed.next;
      if (parsed.fields.length !== columns.length) throw new Error("Column count differs from the header.");
      const field = (name: string) => parsed.fields[columns.indexOf(name)]?.trim();
      const result = intakeSchema.safeParse({ source: field("source"), raw_text: field("raw_text"), external_id: field("external_id") || undefined });
      if (!result.success) throw new Error(result.error.issues.map(issue => issue.path.join(".") + ": " + issue.message).join(" · "));
      rows.push({ number, input: result.data, state: "queued", detail: "Waiting" });
    } catch (error) {
      if (cursor === start) {
        const newline = text.indexOf("\n", start);
        cursor = newline < 0 ? text.length : newline + 1;
      }
      rows.push({ number, state: "failed", detail: error instanceof Error ? error.message : "Invalid row" });
    }
  }
  if (!rows.length) throw new Error("The CSV contains a header but no data rows.");
  return rows;
}
