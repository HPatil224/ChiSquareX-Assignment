"use client";

import { useEffect, useState, useRef, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import type { BatchRow } from "../lib/leads/csv";

type Batch = { name: string; rows: BatchRow[] };
const storageKey = "chisquarex.csv-batch.v1";

export default function BatchForm() {
  const [batch, setBatch] = useState<Batch | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const lock = useRef(false);
  const router = useRouter();

  useEffect(() => {
    try {
      const stored = sessionStorage.getItem(storageKey);
      if (!stored) return;
      const previous: Batch = JSON.parse(stored);
      for (const row of previous.rows) {
        if (row.state === "processing") {
          row.state = "failed";
          row.detail = "Interrupted. Check the inbox before resubmitting this row.";
        }
      }
      setBatch(previous);
    } catch { /* The form also works without browser storage. */ }
  }, []);

  function show(next: Batch) {
    setBatch({ ...next, rows: [...next.rows] });
    try { sessionStorage.setItem(storageKey, JSON.stringify(next)); } catch { /* Continue in memory. */ }
  }

  async function processRows(next: Batch) {
    for (const row of next.rows) {
      if (row.state !== "queued") continue;
      row.state = "processing";
      row.detail = "Processing";
      show(next);
      try {
        let response: Response;
        let attempts = 0;
        do {
          response = await fetch("/api/batch/rows", { method: "POST",
            headers: { "Content-Type": "application/json" }, body: JSON.stringify(row.input) });
          attempts++;
          if (response.status !== 429 || attempts >= 12) break;
          row.detail = "Waiting for batch worker";
          show(next);
          await new Promise(resolve => setTimeout(resolve, 4000 + Math.random() * 1000));
        } while (true);
        const result = await response.json();
        if (!response.ok || !result.lead_id) throw new Error(result.error || "Could not confirm this row was saved.");
        row.state = "saved";
        row.detail = result.status;
        row.leadId = result.lead_id;
      } catch (cause) {
        row.state = "failed";
        row.detail = cause instanceof Error ? cause.message : "Row processing failed";
      }
      show(next);
    }
    router.refresh();
  }

  async function run(event: FormEvent, resume = false) {
    event.preventDefault();
    if (lock.current) return;
    lock.current = true;
    setBusy(true);
    setError("");
    try {
      if (resume && batch) await processRows(batch);
      else if (file) {
        if (file.size > 512 * 1024) throw new Error("CSV size limit is 512 KiB.");
        const response = await fetch("/api/batch", { method: "POST", headers: { "Content-Type": "text/csv" }, body: file });
        const result = await response.json();
        if (!response.ok) throw new Error(result.error || "Upload failed.");
        const next = { name: file.name, rows: result.rows };
        show(next);
        await processRows(next);
      }
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Upload failed."); }
    finally { lock.current = false; setBusy(false); }
  }

  return <section className="panel batch"><h2>Bulk CSV upload</h2>
    <form onSubmit={run}><label htmlFor="batch-file">CSV file</label>
      <input id="batch-file" type="file" accept=".csv,text/csv" disabled={busy} onChange={e => setFile(e.target.files?.[0] ?? null)}/>
      <p><small>Required columns: source, raw_text. Optional: external_id. Up to 100 rows, 512 KiB.</small></p>
      <a href="/sample-leads.csv" download>Download sample CSV</a>
      <button className="primary" disabled={!file || busy}>{busy ? "Processing batch…" : "Upload and process"}</button>
    </form>
    {error && <p role="alert">{error}</p>}
    {batch && <div><p role="status"><strong>{batch.name}</strong> · {batch.rows.filter(r => r.state === "saved").length} saved · {batch.rows.filter(r => r.state === "failed").length} failed · {batch.rows.length} total</p>
      {!busy && batch.rows.some(r => r.state === "queued") && <button onClick={e => run(e,true)}>Resume pending rows</button>}
      <ol className="batch-results">{batch.rows.map(row => <li key={row.number}><strong>{row.state}</strong> · {row.detail}{row.leadId && <small> · {row.leadId}</small>}</li>)}</ol>
    </div>}
  </section>;
}
