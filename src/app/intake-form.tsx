"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import Link from "next/link";
import { isLeadStatus, statuses, type LeadStatus } from "../lib/leads/status";

const samples = [
  { label: "Sales inquiry", source: "email", text: "Hi! I'm Neha from Lotus Clinic. We're looking to automate invoice processing next month. Could you send pricing? Reach me at demo.clinic@gmail.com." },
  { label: "Support request", source: "dm", text: "Hey, our last invoice was charged twice. Can someone help our team fix the billing issue?" },
  { label: "Spam message", source: "form", text: "BUY CHEAP FOLLOWERS NOW!!! Click here for instant social media growth!!!" },
];

export default function IntakeForm() {
  const router = useRouter();
  const [source, setSource] = useState("email");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState<{ id: string; status: LeadStatus; reason: string } | null>(null);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!message.trim() || busy) return;
    setError("");
    setSaved(null);
    setBusy(true);
    try {
      const response = await fetch("/api/ingest", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ source, raw_text: message }),
      });
      const data = await response.json();
      if (!response.ok || !isLeadStatus(data.status) || !data.lead_id) throw new Error(data.error || "Could not confirm the lead was saved.");
      setSaved({ id: data.lead_id, status: data.status, reason: (data.duplicate ? "Duplicate submission. Showing the original lead. " : "") + data.routing_reason });
      setMessage("");
      router.refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Unable to submit the lead.");
    } finally {
      setBusy(false);
    }
  }

  return <section className="intake panel">
    <h2>Single lead</h2>
    <form onSubmit={submit}><fieldset disabled={busy}>
      <label htmlFor="source">Source</label>
      <select id="source" value={source} onChange={e => setSource(e.target.value)}>
        <option value="email">Email</option><option value="form">Form</option>
        <option value="dm">Direct message</option><option value="transcript">Transcript</option>
      </select>
      <label htmlFor="message">Original message</label>
      <textarea id="message" required rows={8} placeholder="Paste the inquiry here…" value={message} onChange={e => setMessage(e.target.value)} />
      <span className="label">Try a sample</span>
      <div className="samples">{samples.map(sample => <button key={sample.label} type="button" onClick={() => {
        setMessage(sample.text); setSource(sample.source); setSaved(null); setError("");
      }}>{sample.label}</button>)}</div>
      <button className="primary" disabled={busy || !message.trim()}>{busy ? "Processing lead…" : "Submit lead"}</button>
    </fieldset></form>
    {error && <p role="alert">{error}</p>}
    {saved && <div className="receipt" role="status"><strong>Lead saved · <Link href={`/?status=${saved.status}`}>{statuses[saved.status]}</Link></strong><p>{saved.reason}</p><small>{saved.id}</small></div>}
  </section>;
}

