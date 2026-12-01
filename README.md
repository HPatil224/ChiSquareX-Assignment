# ChiSquareX Lead Intake & Triage

Next.js and TypeScript application for the ChiSquareX winter internship assignment. The initial scaffold includes request validation, an extraction schema, and a Supabase migration.

## Local development

Use Node.js 22.13 or later. Install dependencies with `npm ci`, start the app with `npm run dev`, and open `http://localhost:3000`. Run `npm run typecheck` and `npm run build` to check the project.

The server configuration template is `.env.example`. Store real values in `.env.local`. The migration under `supabase/migrations` defines the initial leads table and restricts direct client access.

## Ingestion status

`POST /api/ingest` validates JSON and the required `source` and `raw_text` fields. Invalid requests return HTTP 400 with JSON details. Valid requests currently return HTTP 503 until processing and persistence are connected.
