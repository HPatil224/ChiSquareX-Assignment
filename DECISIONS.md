# Lead intake and triage decisions

**Architecture.** The form, CSV importer and public API share one Next.js intake function on Vercel. Groq extracts fields from the message. The server checks email MX records and the company website, then applies deterministic routing rules so a reviewer can see why a lead qualified or needs attention. Supabase stores the raw message, results and review state. Auto-qualification or manual approval triggers outbound delivery, with attempts recorded for inspection and retry.

**CSV concurrency and partial failure.** A 50-row upload runs one valid row at a time from the browser. Each server instance accepts one active batch row and spaces starts at least four seconds apart to limit bursts against Groq and DNS. A busy worker returns HTTP 429 and the browser waits before retrying. A malformed row gets its own error while valid rows continue. This keeps the queue simple on the free tier, but separate Vercel instances can each spend provider quota.

**Deduplication.** After trimming the message and normalizing line endings, we derive its database UUID from SHA-256. Source and external ID are excluded so identical text arriving through different channels finds the original lead. Matching on email alone would merge different requests from one person. A replay returns the stored result with HTTP 200. The primary key resolves concurrent inserts so only the winner initiates delivery. Wording changes produce separate leads. Older random-ID records retain their original IDs and fall outside this lookup.

**LLM reliability.** Groq receives a strict JSON schema. Zod checks the returned fields and their agreement with the missing-field list. Invalid JSON or schema violations get one retry. A second invalid response, a provider error or a 15-second request timeout sends the original message to review with unknown fields, zero confidence and a recorded reason.

**API security and input validation.** Groq and Supabase credentials stay on the server. The public API rejects malformed JSON, unsupported sources and blank or non-string messages. CSV intake validates headers and rows and caps uploads at 512 KiB and 100 rows. Website enrichment resolves and checks public IPv4 addresses, connects over HTTPS to a checked address, and enforces a five-second deadline without following redirects.

**Bug fixed.** Extraction sometimes treated “our clinic” as a company name. The prompt now distinguishes descriptions from names, and a backend check clears generic labels and records company_name as missing. An explicit name such as “Lotus Clinic” survives that check.

**With two more weeks.** Move batch processing into a durable queue with a shared provider quota so uploads survive browser closure and simultaneous workers respect one budget. Add regression cases for extraction failures and ambiguous names, and exercise webhook retries under interrupted delivery.
