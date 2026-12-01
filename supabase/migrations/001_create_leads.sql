create table public.leads (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  source text not null check (source in ('email', 'form', 'dm', 'transcript')),
  raw_text text not null check (length(trim(raw_text)) > 0),
  external_id text,
  extracted jsonb not null,
  enrichment jsonb not null,
  status text not null check (status in ('AUTO_QUALIFIED', 'NEEDS_REVIEW', 'REJECTED', 'APPROVED')),
  routing_reason text not null
);

alter table public.leads enable row level security;
revoke all on public.leads from anon, authenticated;
grant select, insert, update on public.leads to service_role;
