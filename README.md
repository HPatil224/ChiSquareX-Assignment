# ChiSquareX Lead Intake & Triage

Next.js and TypeScript application for the ChiSquareX winter internship assignment. The dashboard accepts individual leads and CSV uploads, shows verification and routing results, and lets reviewers approve or reject leads.

## Test the live API

Open the [public dashboard](https://chisquarex-nine.vercel.app/) or submit this support inquiry from PowerShell. The endpoint accepts JSON without credentials.

```powershell
'{"source":"email","raw_text":"Please help me fix the billing error on support ticket CSX-README-47."}' | curl.exe -sS -i -H "Content-Type: application/json" --data-binary "@-" "https://chisquarex-nine.vercel.app/api/ingest"
```

A new message returns HTTP 201 with a lead ID, status, extracted fields, enrichment and routing reason. Repeating the example returns HTTP 200 with the same lead ID and `duplicate: true`. Change the ticket number to test a fresh submission.

## Local development

Use Node.js 22.13 or later. Install dependencies with `npm ci`, start the app with `npm run dev`, and open `http://localhost:3000`. Run `npm run typecheck` and `npm run build` to check the project.

The server configuration template is `.env.example`. Store real values in `.env.local`. The migration under `supabase/migrations` defines the initial leads table and restricts direct client access.

## Ingestion status

`POST /api/ingest` validates the request, sends the message to Groq, and validates the extracted fields with Zod. Configure a server-side Groq key in `LLM_API_KEY`. The default model is `openai/gpt-oss-20b`. Invalid inputs return 400. After extraction the backend checks email MX records and probes the company website over HTTPS. The website check uses public IPv4 addresses, records redirects without following them, and has a five-second deadline. The backend applies deterministic routing and stores the original message and results in Supabase. A confirmed insert returns HTTP 201 with lead_id, status, routing_reason, extracted, and enrichment. Failed extractions are saved for review.
