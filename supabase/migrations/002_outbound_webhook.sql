begin;
create table public.webhook_settings (
  id integer primary key check (id = 1),
  destination text not null
);
alter table public.webhook_settings enable row level security;
revoke all on public.webhook_settings from anon, authenticated;
grant select, insert, update, delete on public.webhook_settings to service_role;

alter table public.leads
  add column webhook_state text check (webhook_state in ('pending','sending','delivered','failed')),
  add column webhook_version integer not null default 0,
  add column webhook_started_at timestamptz,
  add column webhook_attempts jsonb not null default '[]'::jsonb;
notify pgrst, 'reload schema';
commit;
