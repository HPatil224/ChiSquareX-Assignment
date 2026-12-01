# ChiSquareX Lead Intake & Triage

Next.js and TypeScript application for the ChiSquareX winter internship assignment. The initial scaffold includes request validation, an extraction schema, and a Supabase migration.

## Local development

Use Node.js 22.13 or later. Install dependencies with `npm ci`, start the app with `npm run dev`, and open `http://localhost:3000`. Run `npm run typecheck` and `npm run build` to check the project.

The server configuration template is `.env.example`. Store real values in `.env.local`. The migration under `supabase/migrations` defines the initial leads table and restricts direct client access.

## Ingestion status

`POST /api/ingest` validates the request, sends the message to Groq, and validates the extracted fields with Zod. Configure a server-side Groq key in `LLM_API_KEY`. The default model is `openai/gpt-oss-20b`. Invalid inputs return 400. After extraction the backend checks email MX records and probes the company website over HTTPS. The website check uses public IPv4 addresses, records redirects without following them, and has a five-second deadline. The backend applies deterministic routing and stores the original message and results in Supabase. A confirmed insert returns HTTP 201 with lead_id, status, routing_reason, extracted, and enrichment. Failed extractions are saved for review.
