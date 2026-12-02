"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";

export function WebhookControl({ id, host }: { id?: string; host?: string | null }) {
  const [url, setUrl] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const router = useRouter();
  async function submit(value: string) {
    setBusy(true);
    try {
      const response = await fetch("/api/webhook", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify(id ? { action: "retry", id } : { action: "save", url: value }),
      });
      const result = await response.json();
      setMessage(result.message);
      if (response.ok) { setUrl(""); router.refresh(); }
    } catch { setMessage("Request failed. Refresh to check its status."); }
    finally { setBusy(false); }
  }
  return <div>{id ? <button disabled={busy} onClick={() => submit("")}>Retry Webhook</button> :
    <details className="panel"><summary>Webhook settings</summary>
      <p>Destination: {host || "Not configured"}</p>
      <form onSubmit={e => { e.preventDefault(); submit(url); }}>
        <label>Destination URL<input type="url" required placeholder="https://…" value={url} onChange={e => setUrl(e.target.value)}/></label>
        <button disabled={busy}>Save destination</button>
        {host && <button disabled={busy} type="button" onClick={() => submit("")}>Clear destination</button>}
      </form>
    </details>}
    <small role="status">{busy ? "Working…" : message}</small></div>;
}
